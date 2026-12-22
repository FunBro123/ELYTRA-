const MAX_ENTRIES = 200000;

export function parseThreatFeed(input) {
  if (typeof input !== "string") return [];
  const domains = new Set();
  for (const rawLine of input.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith("!") || line.startsWith("//")) continue;
    const fields = line.split(/\s+/);
    let candidate = fields[0].toLowerCase();
    if (candidate === "0.0.0.0" || candidate === "127.0.0.1" || candidate === "::1") {
      candidate = (fields[1] || "").toLowerCase();
      if (!candidate) continue;
    }
    if (candidate.includes("://")) {
      try { candidate = new URL(candidate).hostname.toLowerCase(); } catch { continue; }
    }
    candidate = candidate.replace(/^\*\./, "").replace(/^\./, "").replace(/\.$/, "");
    if (candidate.startsWith("www.")) candidate = candidate.slice(4);
    if (candidate.length > 253 || !candidate.includes(".")) continue;
    if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(candidate)) continue;
    domains.add(candidate);
    if (domains.size >= MAX_ENTRIES) break;
  }
  return [...domains];
}
