// PinkGiraffe — Phase 2a
// Counts the page's network requests, separates first- vs third-party, and
// lists the third-party domains (plain text) after the page settles.
// Minimal on purpose: this is to prove the detection works, not to look nice.

(() => {
  if (window.top !== window) return;                       // top page only
  if (document.getElementById("pinkgiraffe-host")) return; // don't inject twice

  // registered domain (eTLD+1): "fonts.googleapis.com" -> "googleapis.com"
  function getRegisteredDomain(url) {
    try {
      const parts = new URL(url).hostname.split(".");
      return parts.slice(-2).join(".");
    } catch {
      return null; // data:, blob:, etc.
    }
  }

  const state = {
    pageDomain: getRegisteredDomain(window.location.href),
    firstParty: 0,
    thirdParty: new Map(), // domain -> request count
  };

  function processEntries(entries) {
    for (const entry of entries) {
      const domain = getRegisteredDomain(entry.name);
      if (!domain) continue;
      if (domain === state.pageDomain) state.firstParty++;
      else state.thirdParty.set(domain, (state.thirdParty.get(domain) || 0) + 1);
    }
  }

  // minimal panel
  const host = document.createElement("div");
  host.id = "pinkgiraffe-host";
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <style>
      :host { all: initial; }
      .pg { position: fixed; bottom: 16px; right: 16px; z-index: 2147483647;
        width: 280px; max-height: 60vh; overflow-y: auto;
        font: 12px/1.5 monospace; color: #000; background: #fff;
        border: 1px solid #000; padding: 8px 10px; }
      b { display: block; margin-bottom: 6px; }
    </style>
    <div class="pg" id="pg-out">PinkGiraffe: waiting…</div>
  `;
  document.body.appendChild(host);

  function render() {
    const rows = [...state.thirdParty.entries()].sort((a, b) => b[1] - a[1]);
    const lines = rows.map(([domain, count]) => `${count}\t${domain}`).join("\n");
    shadow.getElementById("pg-out").innerHTML =
      `<b>PinkGiraffe — ${state.pageDomain}</b>` +
      `first-party: ${state.firstParty} | third-party: ${rows.length}\n\n` +
      (lines || "(no third-party domains)");
    shadow.getElementById("pg-out").style.whiteSpace = "pre";
  }

  // count silently as requests arrive...
  const observer = new PerformanceObserver((list) => processEntries(list.getEntries()));
  observer.observe({ type: "resource", buffered: true });

  // ...then show the result once, a second after the page load fires.
  function showAfterLoad() {
    setTimeout(render, 1000);
  }
  if (document.readyState === "complete") showAfterLoad();
  else window.addEventListener("load", showAfterLoad);
})();
