// PinkGiraffe — Phase 2b background service worker.
// Uses chrome.webRequest to see OUTBOUND request data that content scripts
// can't, remembers a tiny flag record per (tab, domain), and hands it to the
// page's panel on request. Pure logic lives in traffic.js.

import { analyzeRequest, summarize } from "./traffic.js";

// tabId -> Map(domain -> { params, cookie, auth })
const trafficByTab = new Map();

// The set of domains currently blocked (kept in sync with the app). Used to tell
// the on-page panel which domains are blocked, and to enforce the block rules.
let blockedDomains = new Set();

// Where the local PinkGiraffe assessor app listens. We POST each page's
// third-party traffic here so the app can score it, log it, and show it on the
// dashboard at http://127.0.0.1:8787/.
const ASSESSOR_URL = "http://127.0.0.1:8787/analyze";

// Send one tab's captured traffic to the local assessor. Fire-and-forget: if the
// app isn't running we just ignore the error, so the extension still works alone.
async function sendToAssessor(tab, byDomain) {
  const requests = summarize(byDomain); // [{ domain, params, cookie, auth }, ...]
  if (requests.length === 0) return;    // nothing worth sending

  const page = tab?.url || "";
  let pageDomain = "";
  try {
    pageDomain = new URL(page).hostname;
  } catch {
    /* some tabs (e.g. chrome://) have no normal URL — leave it blank */
  }

  try {
    await fetch(ASSESSOR_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ page, pageDomain, requests }),
    });
  } catch {
    /* assessor not running / unreachable -> ignore; the panel still works */
  }
}

// --- Enforcement: actually BLOCK the domains the app says to block -----------
// The app serves the user's blocklist at /api/blocklist. We turn each domain
// into a declarativeNetRequest rule that blocks ALL requests to it, so a blocked
// tracker receives none of your data. We refresh it on a schedule and right
// after reporting traffic, so blocking in the app takes effect almost at once.
const BLOCKLIST_URL = "http://127.0.0.1:8787/api/blocklist";

async function syncBlocklist() {
  // If the blocking API isn't available (permission not active), do nothing —
  // never let this break the worker.
  if (!chrome.declarativeNetRequest) return;

  let domains = [];
  try {
    const res = await fetch(BLOCKLIST_URL);
    domains = (await res.json()).domains || [];
  } catch {
    return; // app not running -> keep whatever block rules we already have
  }

  // Remember the blocklist so the on-page panel can mark blocked domains.
  blockedDomains = new Set(domains);

  // Replace ALL our dynamic rules with one block rule per blocked domain.
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.map((r) => r.id);
  const addRules = domains.map((domain, i) => ({
    id: i + 1,
    priority: 1,
    action: { type: "block" },
    // requestDomains matches the domain AND its subdomains, so blocking
    // "doubleclick.net" also blocks "stats.g.doubleclick.net".
    condition: { requestDomains: [domain] },
  }));

  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
}

// Service workers sleep, so a repeating alarm is more reliable than setInterval.
// Every use of chrome.alarms is guarded so a missing 'alarms' permission can
// NEVER break service-worker registration (that was causing "Status code: 15").
chrome.runtime.onStartup.addListener(syncBlocklist);
chrome.runtime.onInstalled.addListener(() => {
  syncBlocklist();
  if (chrome.alarms) chrome.alarms.create("pg-sync-blocklist", { periodInMinutes: 1 });
});
if (chrome.alarms) {
  chrome.alarms.onAlarm.addListener((a) => {
    if (a.name === "pg-sync-blocklist") syncBlocklist();
  });
}

// --- capture: runs once per request, all work is O(1) -----------------------
chrome.webRequest.onBeforeSendHeaders.addListener(
  (details) => {
    // New top-level navigation = fresh page: clear this tab's old data.
    if (details.type === "main_frame") {
      trafficByTab.delete(details.tabId);
      return;
    }
    if (details.tabId < 0) return; // not tied to a tab

    const info = analyzeRequest(details); // {domain,params,cookie,auth} or null
    if (!info) return; // first-party, or sends no data -> ignore

    // get-or-create this tab's domain map  (Map lookup = O(1))
    let byDomain = trafficByTab.get(details.tabId);
    if (!byDomain) {
      byDomain = new Map();
      trafficByTab.set(details.tabId, byDomain);
    }

    // get-or-create this domain's flag record  (Map lookup = O(1))
    let rec = byDomain.get(info.domain);
    if (!rec) {
      rec = { params: false, cookie: false, auth: false };
      byDomain.set(info.domain, rec);
    }

    // merge flags: constant work, constant memory per domain.
    rec.params ||= info.params;
    rec.cookie ||= info.cookie;
    rec.auth ||= info.auth;
  },
  { urls: ["<all_urls>"] },
  ["requestHeaders", "extraHeaders"]
);

// --- answer the page when it asks -------------------------------------------
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "getTraffic" && sender.tab) {
    const byDomain = trafficByTab.get(sender.tab.id);
    // Annotate each domain with whether it's currently blocked, so the panel
    // can show a clear BLOCKED indicator.
    const rows = summarize(byDomain).map((r) => ({
      ...r,
      blocked: blockedDomains.has(r.domain),
    }));
    sendResponse(rows);                       // answer the page's own panel
    sendToAssessor(sender.tab, byDomain);     // ALSO push it to the local app
    syncBlocklist();                          // and refresh what we should block
  }
});

// --- tidy up when a tab closes ----------------------------------------------
chrome.tabs.onRemoved.addListener((tabId) => trafficByTab.delete(tabId));
