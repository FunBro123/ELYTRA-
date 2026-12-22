const WEB = new Set(["http:", "https:"]);
const EXTERNAL = new Set(["mailto:", "tel:", "sms:", "geo:", "intent:", "tg:", "viber:", "whatsapp:"]);
const ALWAYS_BLOCK = new Set(["javascript:", "data:", "file:", "vbscript:", "blob:", "filesystem:"]);

function hostMatches(host, rule) {
  const normalized = String(rule || "").trim().toLowerCase().replace(/^\*\./, "").replace(/^\./, "");
  return !!normalized && (host === normalized || host.endsWith("." + normalized));
}

export function classifyNavigation(raw, options = {}) {
  let url;
  try { url = new URL(String(raw)); }
  catch { return { action: "block", reason: "Некорректный адрес", url: String(raw) }; }

  const protocol = url.protocol.toLowerCase();
  if (ALWAYS_BLOCK.has(protocol)) {
    return { action: "block", reason: "Этот протокол может выполнять код или обращаться к локальным данным.", url: url.href };
  }

  const nexSchemes = new Set(["nex:", "nexchat:", "nexmusic:", "nexos:", "elytra-nex:"]);
  const nexDomains = Array.isArray(options.nexDomains) ? options.nexDomains : [];
  if (nexSchemes.has(protocol) || (WEB.has(protocol) && nexDomains.some(rule => hostMatches(url.hostname.toLowerCase(), rule)))) {
    return { action: "allow", trusted: "nex", url: url.href };
  }

  if (WEB.has(protocol)) {
    const host = url.hostname.toLowerCase();
    const blocked = (options.blockedDomains || []).some(rule => hostMatches(host, rule));
    if (blocked) return { action: "block", reason: "Домен находится в списке заблокированных сайтов ELYTRA.", url: url.href };
    const threatMatch = (options.threatDomains || []).some(rule => hostMatches(host, rule));
    if (threatMatch) return { action: "block", reason: "Домен найден в обновляемом списке фишинговых сайтов.", source: "community-threat-feed", url: url.href };
    return { action: "allow", trusted: false, url: url.href };
  }

  if (EXTERNAL.has(protocol)) {
    return { action: "confirm-external", reason: "Ссылка пытается открыть другое приложение или системную функцию.", url: url.href };
  }

  return { action: "block", reason: "Неподдерживаемый или потенциально опасный протокол: " + protocol, url: url.href };
}

export function normalizeDomainRules(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(x => String(x).trim().toLowerCase()).filter(x => /^[a-z0-9.-]+$/.test(x) && !x.startsWith("-") && !x.endsWith("-")))];
}
