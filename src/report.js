function mark(passed) { return passed ? "✅" : "❌"; }

export function createMarkdownReport(report) {
  const lines = [
    "# Web delivery audit", "",
    `**Status:** ${mark(report.passed)} ${report.passed ? "Passed" : "Failed"}`, "",
    `Generated: ${report.generatedAt}`, ""
  ];
  for (const result of report.results) {
    lines.push(`## ${result.name}`, "", `[${result.finalUrl}](${result.finalUrl})`, "",
      `DNS: ${result.dns.ipv4.length} IPv4, ${result.dns.ipv6.length} IPv6, ${result.dns.cname.length} CNAME record(s)`, "",
      "| Check | Result | Detail |", "| --- | :---: | --- |");
    for (const entry of result.checks) {
      lines.push(`| ${entry.id} | ${mark(entry.passed)} | ${entry.message.replaceAll("|", "\\|")} |`);
    }
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}
