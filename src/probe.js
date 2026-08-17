import { resolve4, resolve6, resolveCname } from "node:dns/promises";
import tls from "node:tls";

async function optionalResolve(resolver, hostname, recordType) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try { return { values: await resolver(hostname), error: null }; } catch (error) {
      if (["ENODATA", "ENOTFOUND"].includes(error.code)) return { values: [], error: null };
      if (attempt === 3) return { values: [], error: `${recordType}: ${error.code ?? error.message}` };
      await new Promise((resolve) => setTimeout(resolve, attempt * 200));
    }
  }
}

export async function probeDns(hostname) {
  const [ipv4, ipv6, cname] = await Promise.all([
    optionalResolve(resolve4, hostname, "A"),
    optionalResolve(resolve6, hostname, "AAAA"),
    optionalResolve(resolveCname, hostname, "CNAME")
  ]);
  return {
    ipv4: ipv4.values,
    ipv6: ipv6.values,
    cname: cname.values,
    errors: [ipv4.error, ipv6.error, cname.error].filter(Boolean)
  };
}

export async function probeTls(hostname, port = 443, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host: hostname, port, servername: hostname, rejectUnauthorized: true });
    const timer = setTimeout(() => socket.destroy(new Error("TLS connection timed out")), timeoutMs);
    socket.once("secureConnect", () => {
      clearTimeout(timer);
      const certificate = socket.getPeerCertificate();
      const result = {
        authorized: socket.authorized,
        protocol: socket.getProtocol(),
        validFrom: certificate.valid_from,
        validTo: certificate.valid_to,
        issuer: certificate.issuer?.O ?? certificate.issuer?.CN ?? null,
        subject: certificate.subject?.CN ?? null
      };
      socket.end();
      resolve(result);
    });
    socket.once("error", (error) => { clearTimeout(timer); reject(error); });
  });
}

async function timedFetch(url, timeoutMs) {
  const started = performance.now();
  const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
  return {
    status: response.status,
    url: response.url,
    location: response.headers.get("location"),
    headers: Object.fromEntries(response.headers.entries()),
    responseTimeMs: performance.now() - started
  };
}

export async function probeHttp(startUrl, timeoutMs, maximumHops = 10) {
  const redirects = [];
  let current = startUrl;
  for (let hop = 0; hop <= maximumHops; hop += 1) {
    const response = await timedFetch(current, timeoutMs);
    if (response.status < 300 || response.status >= 400 || !response.location) {
      return { ...response, requestedUrl: startUrl, finalUrl: current, redirects };
    }
    const next = new URL(response.location, current).toString();
    redirects.push({ status: response.status, from: current, to: next, responseTimeMs: response.responseTimeMs });
    current = next;
  }
  throw new Error(`Redirect chain exceeded ${maximumHops} hops`);
}

export async function probeTarget(target, config) {
  const requested = new URL(target.url);
  const [dns, http] = await Promise.all([
    probeDns(requested.hostname),
    probeHttp(target.url, config.settings.timeoutMs)
  ]);
  const final = new URL(http.finalUrl);
  const tlsResult = final.protocol === "https:"
    ? await probeTls(final.hostname, final.port ? Number(final.port) : 443, config.settings.timeoutMs)
    : null;
  const resources = [];
  for (const resource of config.resources) {
    const url = new URL(resource, http.finalUrl).toString();
    try {
      const response = await probeHttp(url, config.settings.timeoutMs);
      resources.push({ path: resource, url, status: response.status, responseTimeMs: response.responseTimeMs });
    } catch (error) {
      resources.push({ path: resource, url, error: error.message });
    }
  }
  return { target, dns, tls: tlsResult, http, resources };
}

export async function probeTargets(config) {
  const results = [];
  for (const target of config.targets) results.push(await probeTarget(target, config));
  return results;
}
