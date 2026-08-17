#!/usr/bin/env node
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { loadConfig } from "./config.js";
import { probeTargets } from "./probe.js";
import { evaluateProbe } from "./evaluate.js";
import { createMarkdownReport } from "./report.js";

function usage() {
  return `Usage: web-delivery-audit --config <file> [options]\n\nOptions:\n  --output <directory>  Override report directory\n  --validate            Validate without probing targets\n  --help                Show this help\n`;
}

function argumentsFor(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--help") args.help = true;
    else if (value === "--validate") args.validate = true;
    else if (["--config", "--output"].includes(value)) {
      if (!argv[index + 1] || argv[index + 1].startsWith("--")) throw new Error(`${value} requires a value`);
      args[value.slice(2)] = argv[++index];
    } else throw new Error(`Unknown option: ${value}`);
  }
  return args;
}

export async function main(argv = process.argv.slice(2)) {
  const args = argumentsFor(argv);
  if (args.help) { process.stdout.write(usage()); return 0; }
  if (!args.config) throw new Error("--config is required");
  const config = await loadConfig(args.config);
  if (args.validate) { process.stdout.write(`Configuration valid: ${config.targets.length} target(s)\n`); return 0; }
  const probes = await probeTargets(config);
  const results = probes.map((probe) => evaluateProbe(probe, config));
  const report = { schemaVersion: 1, generatedAt: new Date().toISOString(), passed: results.every((result) => result.passed), results };
  const directory = path.resolve(args.output ?? config.settings.outputDirectory);
  await mkdir(directory, { recursive: true });
  const markdown = createMarkdownReport(report);
  await writeFile(path.join(directory, "web-delivery-report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await writeFile(path.join(directory, "web-delivery-report.md"), markdown);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, markdown);
  process.stdout.write(`${markdown}\nReports: ${directory}\n`);
  return report.passed ? 0 : 1;
}

main().then((code) => { process.exitCode = code; }).catch((error) => {
  process.stderr.write(`web-delivery-audit: ${error.message}\n`);
  process.exitCode = 2;
});
