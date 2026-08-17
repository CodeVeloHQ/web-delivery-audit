import assert from "node:assert/strict";
import test from "node:test";
import { validateConfig } from "../src/config.js";
import { evaluateProbe } from "../src/evaluate.js";

const config = validateConfig({
  version: 1,
  targets: [{ name: "Example", url: "https://example.com/" }],
  expectations: { canonical_host: "example.com", maximum_response_time_ms: 500 },
  tls: { minimum_days_remaining: 10 },
  headers: { required: { "strict-transport-security": true, "x-content-type-options": "nosniff" } },
  resources: ["/robots.txt"]
});

function probe() {
  return {
    target: config.targets[0],
    dns: { ipv4: ["192.0.2.1"], ipv6: [], cname: [], errors: [] },
    tls: { authorized: true, protocol: "TLSv1.3", validTo: "Sep 30 00:00:00 2026 GMT" },
    http: {
      status: 200, finalUrl: "https://example.com/", redirects: [], responseTimeMs: 120,
      headers: { "strict-transport-security": "max-age=31536000", "x-content-type-options": "nosniff" }
    },
    resources: [{ path: "/robots.txt", status: 200, responseTimeMs: 20 }]
  };
}

test("passes a healthy delivery probe", () => {
  const result = evaluateProbe(probe(), config, new Date("2026-08-16T00:00:00Z"));
  assert.equal(result.passed, true);
  assert.equal(result.failures.length, 0);
});

test("reports delivery failures", () => {
  const unhealthy = probe();
  unhealthy.http.responseTimeMs = 900;
  delete unhealthy.http.headers["strict-transport-security"];
  unhealthy.resources[0].status = 404;
  const result = evaluateProbe(unhealthy, config, new Date("2026-08-16T00:00:00Z"));
  assert.deepEqual(result.failures.map((failure) => failure.id), [
    "response-time", "header:strict-transport-security", "resource:/robots.txt"
  ]);
});
