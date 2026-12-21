const WEB_PROTOCOLS = new Set(["http:", "https:"]);
const DOMAIN_LIKE = /^[\w-]+(?:\.[\w-]+)+(?:[/:?#].*)?$/i;

export function isWebUrl(value) {
  try {
    return WEB_PROTOCOLS.has(new URL(value).protocol);
  } catch {
    return false;
  }
}

export function normalizeAddress(raw, searchEngine = "https://www.google.com/search?q=") {
  const value = String(raw ?? "").trim();
  if (!value) return null;

  try {
    const parsed = new URL(value);
    if (WEB_PROTOCOLS.has(parsed.protocol)) return parsed.href;
  } catch {
    // A plain domain or search query is handled below.
  }

  if (/^[a-z][a-z\d+.-]*:/i.test(value)) return null;
  if (DOMAIN_LIKE.test(value)) {
    try {
      const parsed = new URL("https://" + value);
      return WEB_PROTOCOLS.has(parsed.protocol) ? parsed.href : null;
    } catch {
      return null;
    }
  }

  let engine = searchEngine;
  try {
    const parsed = new URL(engine);
    if (!WEB_PROTOCOLS.has(parsed.protocol)) throw new Error("Unsupported search protocol");
    if (!parsed.searchParams.has("q")) throw new Error("Search URL must contain q");
  } catch {
    engine = "https://www.google.com/search?q=";
  }
  return engine + encodeURIComponent(value);
}
