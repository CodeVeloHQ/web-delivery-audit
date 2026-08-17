import assert from "node:assert/strict";
import test from "node:test";
import { validateConfig } from "../src/config.js";

const valid = { version: 1, targets: [{ name: "Example", url: "https://example.com" }] };

test("normalizes defaults", () => {
  const config = validateConfig(valid);
  assert.equal(config.targets[0].url, "https://example.com/");
  assert.equal(config.expectations.httpsOnly, true);
  assert.equal(config.tls.minimumVersion, "TLSv1.2");
});

test("normalizes required header names", () => {
  const config = validateConfig({ ...valid, headers: { required: { "X-Content-Type-Options": "nosniff" } } });
  assert.equal(config.headers.required["x-content-type-options"], "nosniff");
});

test("rejects invalid targets and settings", () => {
  assert.throws(() => validateConfig({ ...valid, targets: [{ name: "File", url: "file:///tmp/a" }] }), /HTTP or HTTPS/);
  assert.throws(() => validateConfig({ ...valid, settings: { timeout_ms: 0 } }), /timeout_ms/);
  assert.throws(() => validateConfig({ ...valid, expectations: { maximum_redirects: 1.5 } }), /integer/);
  assert.throws(() => validateConfig({ ...valid, tls: { minimum_version: "SSLv3" } }), /unsupported/);
});
