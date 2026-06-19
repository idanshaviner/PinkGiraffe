// PinkGiraffe — pure traffic logic (NO browser/chrome APIs).
// Kept separate so it can be unit-tested in plain Node, and reused by the
// background worker. Every function here is a pure input -> output function.

// Hosts that mean "this machine" — never a real, trackable third party.
function isLoopbackHost(hostname) {
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]"
  );
}

// Registered domain (eTLD+1): "fonts.googleapis.com" -> "googleapis.com".
// Returns null for anything that isn't real web traffic, so it can never be
// misclassified as a third-party leak:
//   - non-web schemes: data:, blob:, file:, chrome:, chrome-extension:, about:
//   - local/loopback hosts: localhost, 127.0.0.1, ::1
// NOTE: still simplified ("last two labels"); slightly wrong for "bbc.co.uk".
export function getRegisteredDomain(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    const hostname = u.hostname;
    if (!hostname || isLoopbackHost(hostname)) return null;
    const parts = hostname.split(".");
    return parts.slice(-2).join(".");
  } catch {
    return null;
  }
}

// Does the request go to a different owner than the page that triggered it?
export function isThirdParty(initiator, requestUrl) {
  const target = getRegisteredDomain(requestUrl);
  const origin = initiator ? getRegisteredDomain(initiator) : null;
  if (!target || !origin) return false; // unknown -> don't flag
  return target !== origin;
}

// Cheap O(1) check: is there a query string at all? (We don't enumerate keys.)
export function hasParams(url) {
  try {
    return new URL(url).search.length > 1; // ">1" because search starts with "?"
  } catch {
    return false;
  }
}

// Keep only the privacy-relevant headers, lower-cased for consistency.
const INTERESTING = new Set(["cookie", "referer", "authorization"]);
export function pickHeaders(headers = []) {
  const found = {};
  for (const h of headers) {
    const name = h.name.toLowerCase();
    if (INTERESTING.has(name)) found[name] = h.value;
  }
  return found;
}

// Decide whether one request is a relevant third-party data-sender.
// Returns null if it should be ignored, otherwise a small flags object.
export function analyzeRequest({ url, initiator, requestHeaders = [] }) {
  if (!isThirdParty(initiator, url)) return null;

  const headers = pickHeaders(requestHeaders);
  const params = hasParams(url);
  const cookie = Boolean(headers.cookie);
  const auth = Boolean(headers.authorization);

  if (!params && !cookie && !auth) return null; // sends nothing meaningful

  return { domain: getRegisteredDomain(url), params, cookie, auth };
}

// How "interesting" a domain is, for sorting (cookie/auth weigh more).
export function severity(flags) {
  return (flags.cookie ? 2 : 0) + (flags.auth ? 2 : 0) + (flags.params ? 1 : 0);
}

// Turn a Map(domain -> flags) into a sorted plain array for display/messaging.
export function summarize(byDomain) {
  if (!byDomain) return [];
  return [...byDomain.entries()]
    .map(([domain, flags]) => ({ domain, ...flags }))
    .sort((a, b) => severity(b) - severity(a) || a.domain.localeCompare(b.domain));
}
