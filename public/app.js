const LS = {
  entries: "mbj.entries",
  install: "mbj.installDismissed",
};

const $ = (id) => document.getElementById(id);

let ENTRIES = [];
let idx = 0;
let turn = null;
let bump = 0;

const stageRef = $("stage");
const spread = $("spread");
const leftMount = $("leftMount");
const rightMount = $("rightMount");
const leftShade = $("leftShade");
const rightShade = $("rightShade");
const leaf = $("leaf");
const leafFront = $("leafFront");
const leafBack = $("leafBack");

const start = { current: null };
const lastX = { current: 0 };
const touchAt = { current: 0 };
let timerId = null;
let rafId = null;

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

function clearTimers() {
  if (timerId !== null) {
    window.clearTimeout(timerId);
    timerId = null;
  }
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId);
    rafId = null;
  }
}

function stageWidth() {
  return Math.max(280, stageRef ? stageRef.clientWidth : 360);
}

function pageHtml(pageIdx, side) {
  if (pageIdx < 0) {
    const startLabel = ENTRIES[0] ? ENTRIES[0].label : "";
    return `<div class="cover">
      <div class="title">Morning Brief Journal</div>
      <div class="meta">Start of journal · ${esc(startLabel)}</div>
      <div class="gutter left"></div>
    </div>`;
  }
  const e = ENTRIES[pageIdx];
  if (!e) return `<div class="cover"><div class="meta"> </div><div class="gutter ${side}"></div></div>`;
  const latest = pageIdx === ENTRIES.length - 1;
  const parts = (e.parts || []).map((p) => `
    <div class="part">
      <div class="part-h">${esc(p.h)}</div>
      ${(p.items || []).map((it) => `<div class="item">• ${esc(it)}</div>`).join("")}
    </div>`).join("");
  return `<div class="sheet ${side}">
    <div class="page-head">
      <div class="page-date">${esc(e.label)}</div>
      <div class="page-num">${latest ? "Today · " : ""}${pageIdx + 1}/${ENTRIES.length}</div>
    </div>
    ${parts}
    <div class="gutter ${side}"></div>
  </div>`;
}

function setMount(el, pageIdx, side) {
  el.innerHTML = pageHtml(pageIdx, side);
}

function finishTurnAnimation(nextTurn, finalIdx, durationMs) {
  clearTimers();
  turn = nextTurn;
  paintTurn();
  timerId = window.setTimeout(() => {
    timerId = null;
    if (finalIdx !== null) idx = finalIdx;
    turn = null;
    paintIdle();
  }, durationMs);
}

function go(d) {
  const target = idx + d;
  if (target < 0 || target >= ENTRIES.length) return;
  clearTimers();
  bump = 0;
  spread.style.transition = "none";
  spread.style.transform = "none";
  const leftBaseIdx = d === 1 ? idx - 1 : idx - 2;
  const rightBaseIdx = d === 1 ? idx + 1 : idx;
  const leafIdx = d === 1 ? idx : idx - 1;
  const startAngle = d === 1 ? 0 : -180;
  const endAngle = d === 1 ? -180 : 0;
  turn = { dir: d, leftBaseIdx, rightBaseIdx, leafIdx, angle: startAngle, animating: false };
  paintTurn();
  rafId = window.requestAnimationFrame(() => {
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      finishTurnAnimation(
        { dir: d, leftBaseIdx, rightBaseIdx, leafIdx, angle: endAngle, animating: true },
        target,
        420,
      );
    });
  });
}

function begin(x, y) {
  clearTimers();
  start.current = { x, y, locked: null };
  lastX.current = x;
}

function moveTo(x, y) {
  if (!start.current) return;
  lastX.current = x;
  const dx = x - start.current.x;
  const dy = y - start.current.y;
  if (start.current.locked === null) {
    if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
    start.current.locked = Math.abs(dx) >= Math.abs(dy) ? "h" : "v";
  }
  if (start.current.locked !== "h") return;

  const w = stageWidth();
  if (dx < 0) {
    if (idx >= ENTRIES.length - 1) {
      turn = null;
      bump = Math.max(-5, (dx / w) * 12);
      paintIdle();
      return;
    }
    bump = 0;
    const p = Math.min(1, Math.max(0, -dx / (w * 0.78)));
    turn = { dir: 1, leftBaseIdx: idx - 1, rightBaseIdx: idx + 1, leafIdx: idx, angle: -p * 180, animating: false };
    paintTurn();
  } else if (dx > 0) {
    if (idx <= 0) {
      turn = null;
      bump = Math.min(5, (dx / w) * 12);
      paintIdle();
      return;
    }
    bump = 0;
    const p = Math.min(1, Math.max(0, dx / (w * 0.78)));
    turn = { dir: -1, leftBaseIdx: idx - 2, rightBaseIdx: idx, leafIdx: idx - 1, angle: -(1 - p) * 180, animating: false };
    paintTurn();
  }
}

function finish(x) {
  if (!start.current) return;
  const dx = x - start.current.x;
  const wasH = start.current.locked === "h";
  start.current = null;
  bump = 0;
  if (!wasH) return;

  if (dx < 0 && idx < ENTRIES.length - 1) {
    const commit = dx < -40;
    finishTurnAnimation(
      { dir: 1, leftBaseIdx: idx - 1, rightBaseIdx: idx + 1, leafIdx: idx, angle: commit ? -180 : 0, animating: true },
      commit ? idx + 1 : null,
      commit ? 380 : 240,
    );
  } else if (dx > 0 && idx > 0) {
    const commit = dx > 40;
    finishTurnAnimation(
      { dir: -1, leftBaseIdx: idx - 2, rightBaseIdx: idx, leafIdx: idx - 1, angle: commit ? 0 : -180, animating: true },
      commit ? idx - 1 : null,
      commit ? 380 : 240,
    );
  } else {
    turn = null;
    paintIdle();
  }
}

function paintIdle() {
  leaf.hidden = true;
  leftShade.hidden = true;
  rightShade.hidden = true;
  setMount(leftMount, idx - 1, "left");
  setMount(rightMount, idx, "right");
  if (bump !== 0) {
    spread.style.transition = "none";
    spread.style.transform = `translateX(${bump}px)`;
  } else {
    spread.style.transition = "transform 0.22s ease";
    spread.style.transform = "none";
  }
  updateNav();
}

function paintTurn() {
  if (!turn) {
    paintIdle();
    return;
  }
  spread.style.transition = "none";
  spread.style.transform = "none";
  setMount(leftMount, turn.leftBaseIdx, "left");
  setMount(rightMount, turn.rightBaseIdx, "right");
  setMount(leafFront, turn.leafIdx, "right");
  setMount(leafBack, turn.leafIdx, "left");

  const absAngle = Math.abs(turn.angle);
  const rad = (absAngle * Math.PI) / 180;
  const midCurl = Math.sin(rad);
  const leftAmt = absAngle > 90 ? ((absAngle - 90) / 90) * 0.24 : 0;
  const rightAmt = absAngle < 90 ? ((90 - absAngle) / 90) * 0.24 : 0;

  if (leftAmt > 0) {
    leftShade.hidden = false;
    leftShade.style.background = `linear-gradient(to left, rgba(0,0,0,${(leftAmt * 1.2).toFixed(3)}) 0%, rgba(0,0,0,${(leftAmt * 0.4).toFixed(3)}) 60%, rgba(0,0,0,0) 100%)`;
  } else {
    leftShade.hidden = true;
  }
  if (rightAmt > 0) {
    rightShade.hidden = false;
    rightShade.style.background = `linear-gradient(to right, rgba(0,0,0,${(rightAmt * 1.2).toFixed(3)}) 0%, rgba(0,0,0,${(rightAmt * 0.4).toFixed(3)}) 60%, rgba(0,0,0,0) 100%)`;
  } else {
    rightShade.hidden = true;
  }

  leaf.hidden = false;
  leaf.style.transition = turn.animating ? "transform 0.4s cubic-bezier(0.22, 0.61, 0.36, 1)" : "none";
  leaf.style.transform = `rotateY(${turn.angle.toFixed(1)}deg)`;

  const frontCurl = leafFront.querySelector(".curl") || Object.assign(document.createElement("div"), { className: "curl" });
  if (!frontCurl.parentNode) leafFront.appendChild(frontCurl);
  frontCurl.style.borderRadius = "2px 10px 10px 2px";
  frontCurl.style.background = `linear-gradient(to right, rgba(0,0,0,${(0.14 * midCurl).toFixed(3)}) 0%, rgba(255,255,255,${(0.08 * midCurl).toFixed(3)}) 35%, rgba(0,0,0,${(0.16 * midCurl).toFixed(3)}) 100%)`;
  leafFront.style.boxShadow = `${(8 * midCurl).toFixed(1)}px 6px ${(18 * midCurl + 4).toFixed(1)}px rgba(0,0,0,${(0.24 * midCurl + 0.06).toFixed(3)})`;

  const backCurl = leafBack.querySelector(".curl") || Object.assign(document.createElement("div"), { className: "curl" });
  if (!backCurl.parentNode) leafBack.appendChild(backCurl);
  backCurl.style.borderRadius = "10px 2px 2px 10px";
  backCurl.style.background = `linear-gradient(to left, rgba(0,0,0,${(0.14 * midCurl).toFixed(3)}) 0%, rgba(255,255,255,${(0.08 * midCurl).toFixed(3)}) 35%, rgba(0,0,0,${(0.16 * midCurl).toFixed(3)}) 100%)`;
  leafBack.style.boxShadow = `${(-8 * midCurl).toFixed(1)}px 6px ${(18 * midCurl + 4).toFixed(1)}px rgba(0,0,0,${(0.24 * midCurl + 0.06).toFixed(3)})`;

  updateNav();
}

function updateNav() {
  const older = $("olderBtn");
  const newer = $("newerBtn");
  const sub = $("sub");
  if (older) older.disabled = idx === 0 || ENTRIES.length === 0;
  if (newer) newer.disabled = idx >= ENTRIES.length - 1 || ENTRIES.length === 0;
  if (sub && ENTRIES[idx]) {
    const e = ENTRIES[idx];
    sub.textContent = idx === ENTRIES.length - 1 ? `Today · ${e.label}` : e.label;
  }
}

function onTStart(e) {
  touchAt.current = Date.now();
  const p = e.touches[0];
  if (p) begin(p.clientX, p.clientY);
}
function onTMove(e) {
  touchAt.current = Date.now();
  const p = e.touches[0];
  if (p) moveTo(p.clientX, p.clientY);
  if (start.current && start.current.locked === "h") e.preventDefault();
}
function onTEnd(e) {
  touchAt.current = Date.now();
  const p = e.changedTouches[0];
  finish(p ? p.clientX : lastX.current);
}
function recentTouch() {
  return Date.now() - touchAt.current < 1000;
}
function onDown(e) {
  if (recentTouch()) return;
  if (e.pointerType === "touch") return;
  begin(e.clientX, e.clientY);
}
function onMove(e) {
  if (recentTouch()) return;
  if (e.pointerType === "touch") return;
  moveTo(e.clientX, e.clientY);
}
function onUp(e) {
  if (recentTouch()) return;
  if (e.pointerType === "touch") return;
  finish(e.clientX);
}
function onKey(e) {
  if (e.key === "ArrowLeft") go(-1);
  if (e.key === "ArrowRight") go(1);
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches
    || window.navigator.standalone === true;
}

function showInstallTip() {
  const tip = $("installTip");
  if (!tip) return;
  if (isStandalone()) return;
  if (localStorage.getItem(LS.install) === "1") return;
  tip.hidden = false;
}

function showBanner(id, text) {
  const el = $(id);
  if (!el) return;
  if (!text) { el.hidden = true; el.textContent = ""; return; }
  el.textContent = text;
  el.hidden = false;
}

async function fetchEntries() {
  const res = await fetch("./entries.json", { cache: "no-store" });
  if (!res.ok) {
    const err = new Error("server");
    err.code = res.status;
    throw err;
  }
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error("bad payload");
  return data;
}

function useEntries(list, { offline } = {}) {
  ENTRIES = list;
  idx = Math.max(0, ENTRIES.length - 1);
  $("offline").hidden = !offline;
  showBanner("err", "");
  paintIdle();
}

async function loadJournal() {
  try {
    const list = await fetchEntries();
    try { localStorage.setItem(LS.entries, JSON.stringify(list)); } catch { /* quota */ }
    useEntries(list);
  } catch {
    let cached = null;
    try { cached = JSON.parse(localStorage.getItem(LS.entries) || "null"); } catch { cached = null; }
    if (Array.isArray(cached) && cached.length) {
      useEntries(cached, { offline: true });
      return;
    }
    showBanner("err", "Couldn't load the journal. Check your connection and try again.");
  }
}

function bindBook() {
  stageRef.addEventListener("touchstart", onTStart, { passive: true });
  stageRef.addEventListener("touchmove", onTMove, { passive: false });
  stageRef.addEventListener("touchend", onTEnd, { passive: true });
  stageRef.addEventListener("touchcancel", onTEnd, { passive: true });
  stageRef.addEventListener("pointerdown", onDown);
  stageRef.addEventListener("pointermove", onMove);
  stageRef.addEventListener("pointerup", onUp);
  stageRef.addEventListener("pointercancel", (e) => { if (recentTouch() || e.pointerType === "touch") return; finish(lastX.current); });
  stageRef.addEventListener("pointerleave", (e) => { if (recentTouch() || e.pointerType === "touch") return; finish(lastX.current); });
  stageRef.addEventListener("keydown", onKey);
  $("olderBtn").addEventListener("click", () => go(-1));
  $("newerBtn").addEventListener("click", () => go(1));
}

function bindChrome() {
  const dismiss = $("installDismiss");
  if (dismiss) {
    dismiss.addEventListener("click", () => {
      localStorage.setItem(LS.install, "1");
      $("installTip").hidden = true;
    });
  }
}

function registerSw() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {});
}

async function boot() {
  bindChrome();
  bindBook();
  showInstallTip();
  registerSw();
  await loadJournal();
}

boot();
