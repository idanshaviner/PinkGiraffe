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
      .badge.blocked { background: #d23b3b; color: #fff; border-color: #d23b3b; font-weight: 700; }
      .row.is-blocked { background: #fdf0f0; }
      .row.is-blocked .domain { text-decoration: line-through; color: #999; }
      /* Risk colour bar on the left of each row. */
      .row.risk-block { border-left: 4px solid #d23b3b; }
      .row.risk-warn  { border-left: 4px solid #c9870a; }
      .row.risk-allow { border-left: 4px solid #1f9d6b; }
      .block-btn { margin-top: 5px; font: inherit; font-size: 11px; padding: 2px 9px;
        border: 1px solid #d23b3b; background: #fff; color: #d23b3b; border-radius: 3px; cursor: pointer; }
      .block-btn:hover { background: #d23b3b; color: #fff; }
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

  function badge(text, extraClass) {
    const b = document.createElement("span");
    b.className = extraClass ? "badge " + extraClass : "badge";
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

    // Header shows how many domains are blocked, so the state is obvious.
    const blockedCount = rows.filter((r) => r.blocked).length;
    sub.textContent = blockedCount
      ? `Sites that received your data — ${blockedCount} blocked:`
      : "Sites that received your data:";

    for (const r of rows) {
      const row = document.createElement("div");
      row.className = "row";
      // Colour the row by risk (blocked wins, then the app's recommendation).
      if (r.blocked) row.classList.add("is-blocked");
      else if (r.recommend === "block") row.classList.add("risk-block");
      else if (r.recommend === "warn") row.classList.add("risk-warn");
      else if (r.recommend === "allow") row.classList.add("risk-allow");

      const d = document.createElement("div");
      d.className = "domain";
      d.textContent = r.domain;
      row.appendChild(d);

      const badges = document.createElement("div");
      badges.className = "badges";
      // Show the BLOCKED badge first so it stands out.
      if (r.blocked) badges.appendChild(badge("🚫 blocked", "blocked"));
      if (r.cookie) badges.appendChild(badge("cookie"));
      if (r.auth) badges.appendChild(badge("auth"));
      if (r.params) badges.appendChild(badge("URL data"));
      row.appendChild(badges);

      // A Block button on risky, not-yet-blocked domains.
      if (!r.blocked && (r.recommend === "warn" || r.recommend === "block")) {
        const btn = document.createElement("button");
        btn.className = "block-btn";
        btn.textContent = "Block";
        btn.addEventListener("click", () => {
          btn.textContent = "Blocking…";
          btn.disabled = true;
          chrome.runtime.sendMessage({ type: "blockDomain", domain: r.domain }, () => refresh());
        });
        row.appendChild(btn);
      }

      list.appendChild(row);
    }
  }

  function refresh() {
    chrome.runtime.sendMessage({ type: "getTraffic" }, (rows) => {
      if (chrome.runtime.lastError) return; // worker not ready — ignore
      render(rows);
    });
  }

  // Show shortly after load, then keep it live so risk colours, new trackers,
  // and blocked state stay up to date (the app's verdicts arrive a beat later).
  function showAfterLoad() {
    setTimeout(refresh, 1000);
    setInterval(refresh, 3000);
  }
  if (document.readyState === "complete") showAfterLoad();
  else window.addEventListener("load", showAfterLoad);
})();
