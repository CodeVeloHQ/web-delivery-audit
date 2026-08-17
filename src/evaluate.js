const TLS_ORDER = ["TLSv1", "TLSv1.1", "TLSv1.2", "TLSv1.3"];

function check(id, passed, message, details = {}) {
  return { id, passed, message, ...details };
}

export function evaluateProbe(probe, config, now = new Date()) {
  const checks = [];
  const final = new URL(probe.http.finalUrl);
  const dnsResolved = probe.dns.ipv4.length + probe.dns.ipv6.length + probe.dns.cname.length > 0;
  checks.push(check("dns", dnsResolved,
    dnsResolved ? "Hostname resolves through DNS" : `DNS resolution failed${probe.dns.errors?.length ? `: ${probe.dns.errors.join(", ")}` : ""}`,
    probe.dns));
  checks.push(check("status", config.expectations.allowedStatuses.includes(probe.http.status),
    `Final HTTP status is ${probe.http.status}`, { actual: probe.http.status }));
  checks.push(check("redirects", probe.http.redirects.length <= config.expectations.maximumRedirects,
    `Redirect chain contains ${probe.http.redirects.length} hop(s)`, { actual: probe.http.redirects.length }));
  checks.push(check("response-time", probe.http.responseTimeMs <= config.expectations.maximumResponseTimeMs,
    `Final response completed in ${Math.round(probe.http.responseTimeMs)} ms`, { actual: probe.http.responseTimeMs }));
  if (config.expectations.httpsOnly) {
    checks.push(check("https", final.protocol === "https:", "Final URL uses HTTPS"));
  }
  if (config.expectations.canonicalHost) {
    checks.push(check("canonical-host", final.hostname === config.expectations.canonicalHost,
      `Final host is ${final.hostname}`, { actual: final.hostname }));
  }
  if (final.protocol === "https:") {
    const validTo = new Date(probe.tls.validTo);
    const daysRemaining = (validTo.getTime() - now.getTime()) / 86400000;
    checks.push(check("tls-authorized", probe.tls.authorized, "TLS certificate is trusted"));
    checks.push(check("tls-expiration", daysRemaining >= config.tls.minimumDaysRemaining,
      `TLS certificate has ${Math.floor(daysRemaining)} day(s) remaining`, { actual: daysRemaining }));
    checks.push(check("tls-version", TLS_ORDER.indexOf(probe.tls.protocol) >= TLS_ORDER.indexOf(config.tls.minimumVersion),
      `TLS negotiated ${probe.tls.protocol}`, { actual: probe.tls.protocol }));
  }
  for (const [name, expected] of Object.entries(config.headers.required)) {
    const actual = probe.http.headers[name];
    const passed = expected === true ? Boolean(actual) : actual?.toLowerCase() === expected.toLowerCase();
    checks.push(check(`header:${name}`, passed,
      actual ? `${name}: ${actual}` : `${name} is missing`, { actual: actual ?? null, expected }));
  }
  for (const resource of probe.resources) {
    checks.push(check(`resource:${resource.path}`, resource.status === 200,
      resource.error ?? `${resource.path} returned ${resource.status}`, { actual: resource.status ?? null }));
  }
  return {
    name: probe.target.name,
    requestedUrl: probe.target.url,
    finalUrl: probe.http.finalUrl,
    dns: probe.dns,
    tls: probe.tls,
    http: probe.http,
    resources: probe.resources,
    checks,
    failures: checks.filter((entry) => !entry.passed),
    passed: checks.every((entry) => entry.passed)
  };
}
