// PinkGiraffe — Phase 2b background service worker.
// Uses chrome.webRequest to see OUTBOUND request data that content scripts
// can't, remembers a tiny flag record per (tab, domain), and hands it to the
// page's panel on request. Pure logic lives in traffic.js.

import { analyzeRequest, summarize } from "./traffic.js";

// tabId -> Map(domain -> { params, cookie, auth })
const trafficByTab = new Map();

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
    sendResponse(summarize(trafficByTab.get(sender.tab.id)));
  }
});

// --- tidy up when a tab closes ----------------------------------------------
chrome.tabs.onRemoved.addListener((tabId) => trafficByTab.delete(tabId));
