import assert from "node:assert/strict";
import test from "node:test";
import { createMarkdownReport } from "../src/report.js";

test("creates a readable report", () => {
  const markdown = createMarkdownReport({
    passed: false,
    generatedAt: "2026-08-16T00:00:00Z",
    results: [{
      name: "Example", finalUrl: "https://example.com/",
      dns: { ipv4: ["192.0.2.1"], ipv6: [], cname: [] },
      checks: [{ id: "header:csp", passed: false, message: "content-security-policy is missing" }]
    }]
  });
  assert.match(markdown, /❌ Failed/);
  assert.match(markdown, /content-security-policy is missing/);
});
