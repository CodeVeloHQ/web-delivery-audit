import { readFile } from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";

function object(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
}

function number(value, label, minimum = 0) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < minimum) {
    throw new Error(`${label} must be a number greater than or equal to ${minimum}`);
  }
}

export function validateConfig(raw) {
  object(raw, "Configuration");
  if (raw.version !== 1) throw new Error("Configuration version must be 1");
  if (!Array.isArray(raw.targets) || raw.targets.length === 0) {
    throw new Error("At least one target is required");
  }
  const targets = raw.targets.map((target, index) => {
    object(target, `Target ${index + 1}`);
    if (typeof target.name !== "string" || !target.name.trim()) {
      throw new Error(`Target ${index + 1} requires a name`);
    }
    let url;
    try { url = new URL(target.url); } catch { throw new Error(`Target ${target.name} has an invalid URL`); }
    if (!["http:", "https:"].includes(url.protocol)) {
      throw new Error(`Target ${target.name} must use HTTP or HTTPS`);
    }
    return { name: target.name.trim(), url: url.toString() };
  });

  const expectations = raw.expectations ?? {};
  object(expectations, "expectations");
  const maximumRedirects = expectations.maximum_redirects ?? 3;
  const maximumResponseTimeMs = expectations.maximum_response_time_ms ?? 2000;
  number(maximumRedirects, "expectations.maximum_redirects");
  if (!Number.isInteger(maximumRedirects)) {
    throw new Error("expectations.maximum_redirects must be an integer");
  }
  number(maximumResponseTimeMs, "expectations.maximum_response_time_ms");
  if (expectations.https_only !== undefined && typeof expectations.https_only !== "boolean") {
    throw new Error("expectations.https_only must be a boolean");
  }
  if (expectations.canonical_host !== undefined &&
      (typeof expectations.canonical_host !== "string" || !expectations.canonical_host.trim())) {
    throw new Error("expectations.canonical_host must be a non-empty string");
  }
  const allowedStatuses = expectations.allowed_statuses ?? [200];
  if (!Array.isArray(allowedStatuses) || allowedStatuses.some((status) => !Number.isInteger(status))) {
    throw new Error("expectations.allowed_statuses must be an array of integers");
  }

  const tls = raw.tls ?? {};
  object(tls, "tls");
  const minimumDaysRemaining = tls.minimum_days_remaining ?? 14;
  number(minimumDaysRemaining, "tls.minimum_days_remaining");
  const minimumVersion = tls.minimum_version ?? "TLSv1.2";
  if (!["TLSv1", "TLSv1.1", "TLSv1.2", "TLSv1.3"].includes(minimumVersion)) {
    throw new Error("tls.minimum_version is unsupported");
  }

  const headers = raw.headers ?? {};
  object(headers, "headers");
  const requiredHeaders = headers.required ?? {};
  object(requiredHeaders, "headers.required");
  for (const [name, expected] of Object.entries(requiredHeaders)) {
    if (!["boolean", "string"].includes(typeof expected)) {
      throw new Error(`Required header ${name} must be a boolean or string`);
    }
  }

  const resources = raw.resources ?? [];
  if (!Array.isArray(resources) || resources.some((resource) => typeof resource !== "string")) {
    throw new Error("resources must be an array of strings");
  }
  const settings = raw.settings ?? {};
  object(settings, "settings");
  const timeoutMs = settings.timeout_ms ?? 10000;
  number(timeoutMs, "settings.timeout_ms", 1);

  return {
    version: 1,
    targets,
    expectations: {
      httpsOnly: expectations.https_only ?? true,
      canonicalHost: expectations.canonical_host ?? null,
      maximumRedirects,
      maximumResponseTimeMs,
      allowedStatuses
    },
    tls: { minimumDaysRemaining, minimumVersion },
    headers: { required: Object.fromEntries(Object.entries(requiredHeaders).map(([key, value]) => [key.toLowerCase(), value])) },
    resources,
    settings: { outputDirectory: settings.output_directory ?? "reports", timeoutMs }
  };
}

export async function loadConfig(filePath) {
  return validateConfig(YAML.parse(await readFile(path.resolve(filePath), "utf8")));
}
