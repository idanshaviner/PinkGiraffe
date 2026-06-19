// Tests for the pure traffic logic. Run with:  npm test   (or: node --test tests/)
// These prove the detection catches the right requests and ignores the rest.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  getRegisteredDomain,
  isThirdParty,
  hasParams,
  pickHeaders,
  analyzeRequest,
  summarize,
} from "../extension/traffic.js";

test("getRegisteredDomain extracts the eTLD+1", () => {
  assert.equal(getRegisteredDomain("https://fonts.googleapis.com/css"), "googleapis.com");
  assert.equal(getRegisteredDomain("https://example.com/x?y=1"), "example.com");
  assert.equal(getRegisteredDomain("data:image/png;base64,AAAA"), null); // no real domain
});

test("getRegisteredDomain ignores non-web schemes", () => {
  assert.equal(getRegisteredDomain("data:text/html,hi"), null);
  assert.equal(getRegisteredDomain("blob:https://x.com/abc-123"), null);
  assert.equal(getRegisteredDomain("file:///Users/me/page.html"), null);
  assert.equal(getRegisteredDomain("chrome://settings"), null);
  assert.equal(getRegisteredDomain("chrome-extension://abcd/page.html"), null);
  assert.equal(getRegisteredDomain("about:blank"), null);
});

test("getRegisteredDomain ignores localhost / loopback", () => {
  assert.equal(getRegisteredDomain("http://localhost:3000/app"), null);
  assert.equal(getRegisteredDomain("http://127.0.0.1:8080/"), null);
  assert.equal(getRegisteredDomain("http://[::1]:9000/"), null);
});

test("isThirdParty never flags local or non-web traffic", () => {
  // normal page -> request to localhost: local, so not a third-party leak
  assert.equal(isThirdParty("https://cnn.com", "http://localhost:3000/x"), false);
  // browser-internal page as the origin: unknown owner -> never flag
  assert.equal(isThirdParty("chrome://settings", "https://doubleclick.net/ad"), false);
});

test("analyzeRequest ignores loopback and non-web targets", () => {
  // a request to 127.0.0.1 with a cookie must NOT be reported
  assert.equal(
    analyzeRequest({
      url: "http://127.0.0.1:5000/collect?uid=1",
      initiator: "https://cnn.com",
      requestHeaders: [{ name: "Cookie", value: "a=1" }],
    }),
    null
  );
  // a data: URL must NOT be reported
  assert.equal(
    analyzeRequest({
      url: "data:text/html,hi",
      initiator: "https://cnn.com",
      requestHeaders: [],
    }),
    null
  );
});

test("isThirdParty: same owner is first-party, different owner is third-party", () => {
  assert.equal(isThirdParty("https://cnn.com", "https://images.cnn.com/a.jpg"), false);
  assert.equal(isThirdParty("https://cnn.com", "https://doubleclick.net/ad"), true);
  assert.equal(isThirdParty(undefined, "https://x.com"), false); // unknown origin
});

test("hasParams detects a query string", () => {
  assert.equal(hasParams("https://x.com/p?id=1"), true);
  assert.equal(hasParams("https://x.com/p"), false);
});

test("pickHeaders keeps only interesting headers, case-insensitively", () => {
  const h = pickHeaders([
    { name: "Cookie", value: "uid=1" },
    { name: "Accept", value: "*/*" },
    { name: "Referer", value: "https://cnn.com" },
  ]);
  assert.equal(h.cookie, "uid=1");
  assert.equal(h.referer, "https://cnn.com");
  assert.equal(h.accept, undefined); // dropped
});

test("analyzeRequest FLAGS a third-party tracker that sends cookie + params", () => {
  const info = analyzeRequest({
    url: "https://doubleclick.net/ad?id=42",
    initiator: "https://cnn.com",
    requestHeaders: [{ name: "Cookie", value: "uid=abc" }],
  });
  assert.deepEqual(info, { domain: "doubleclick.net", params: true, cookie: true, auth: false });
});

test("analyzeRequest IGNORES first-party requests", () => {
  const info = analyzeRequest({
    url: "https://cnn.com/logo.png?v=1",
    initiator: "https://cnn.com",
    requestHeaders: [],
  });
  assert.equal(info, null);
});

test("analyzeRequest IGNORES third-party requests that send no data", () => {
  const info = analyzeRequest({
    url: "https://cdn.somefonts.net/font.woff", // no params
    initiator: "https://cnn.com",
    requestHeaders: [{ name: "Accept", value: "*/*" }], // no cookie/auth
  });
  assert.equal(info, null);
});

test("analyzeRequest flags an auth-token leak even without params/cookie", () => {
  const info = analyzeRequest({
    url: "https://api.tracker.io/collect",
    initiator: "https://cnn.com",
    requestHeaders: [{ name: "Authorization", value: "Bearer xyz" }],
  });
  assert.deepEqual(info, { domain: "tracker.io", params: false, cookie: false, auth: true });
});

test("summarize sorts most-sensitive first and flattens flags", () => {
  const byDomain = new Map([
    ["a-static.com", { params: true, cookie: false, auth: false }],
    ["b-tracker.com", { params: true, cookie: true, auth: false }],
  ]);
  const rows = summarize(byDomain);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].domain, "b-tracker.com"); // cookie => higher severity, sorts first
  assert.deepEqual(rows[0], { domain: "b-tracker.com", params: true, cookie: true, auth: false });
});

test("summarize handles an empty / missing tab gracefully", () => {
  assert.deepEqual(summarize(undefined), []);
  assert.deepEqual(summarize(new Map()), []);
});
