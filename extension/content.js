// PinkGiraffe — Phase 2b panel (display only).
// Asks the background worker for this tab's captured data and shows it as a
// clean list of third-party domains with badges (no numbers). Top-right, with
// a button to collapse/expand.

(() => {
  if (window.top !== window) return;                       // top page only
  if (document.getElementById("pinkgiraffe-host")) return; // don't inject twice

  const host = document.createElement("div");
  host.id = "pinkgiraffe-host";
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <style>
      :host { all: initial; }
      .pg { position: fixed; top: 12px; right: 12px; z-index: 2147483647;
        width: 260px; max-height: 70vh; display: flex; flex-direction: column;
        font: 13px/1.4 system-ui, sans-serif; color: #000; background: #fff;
        border: 1px solid #000; border-radius: 6px; overflow: hidden;
        box-shadow: 0 4px 14px rgba(0,0,0,.15); }
      .head { display: flex; align-items: center; gap: 6px; padding: 8px 10px;
        border-bottom: 1px solid #000; }
      .title { font-weight: 700; flex: 1; }
      .toggle { border: 1px solid #000; background: #fff; cursor: pointer;
        width: 22px; height: 22px; border-radius: 4px; font: inherit; line-height: 1; }
      .sub { padding: 6px 10px; border-bottom: 1px solid #ddd; color: #444; }
      .list { overflow-y: auto; }
      .row { padding: 6px 10px; border-bottom: 1px solid #eee; }
      .domain { word-break: break-all; }
      .badges { margin-top: 3px; }
      .badge { display: inline-block; border: 1px solid #000; border-radius: 3px;
        padding: 0 5px; margin-right: 4px; font-size: 11px; }
      .pg.is-collapsed .sub, .pg.is-collapsed .list { display: none; }
    </style>
    <div class="pg" id="pg-panel">
      <div class="head">
        <span class="title">🦒 PinkGiraffe</span>
        <button class="toggle" id="pg-toggle" title="Hide">–</button>
      </div>
      <div class="sub" id="pg-sub">Scanning…</div>
      <div class="list" id="pg-list"></div>
    </div>
  `;
  document.body.appendChild(host);

  // collapse / expand
  const panel = shadow.getElementById("pg-panel");
  const toggle = shadow.getElementById("pg-toggle");
  toggle.addEventListener("click", () => {
    const collapsed = panel.classList.toggle("is-collapsed");
    toggle.textContent = collapsed ? "+" : "–";
    toggle.title = collapsed ? "Show" : "Hide";
  });

  function badge(text) {
    const b = document.createElement("span");
    b.className = "badge";
    b.textContent = text;
    return b;
  }

  function render(rows) {
    const sub = shadow.getElementById("pg-sub");
    const list = shadow.getElementById("pg-list");
    list.replaceChildren();

    if (!rows || rows.length === 0) {
      sub.textContent = "No third-party data detected";
      return;
    }
    sub.textContent = "Sites that received your data:";

    for (const r of rows) {
      const row = document.createElement("div");
      row.className = "row";

      const d = document.createElement("div");
      d.className = "domain";
      d.textContent = r.domain;
      row.appendChild(d);

      const badges = document.createElement("div");
      badges.className = "badges";
      if (r.cookie) badges.appendChild(badge("cookie"));
      if (r.auth) badges.appendChild(badge("auth"));
      if (r.params) badges.appendChild(badge("URL data"));
      row.appendChild(badges);

      list.appendChild(row);
    }
  }

  function refresh() {
    chrome.runtime.sendMessage({ type: "getTraffic" }, (rows) => {
      if (chrome.runtime.lastError) return; // worker not ready — ignore
      render(rows);
    });
  }

  // Show once, a second after the page settles.
  function showAfterLoad() {
    setTimeout(refresh, 1000);
  }
  if (document.readyState === "complete") showAfterLoad();
  else window.addEventListener("load", showAfterLoad);
})();
