// Code with Atharva — interactions
// Boot loader (dotted ring + "BOOTING AGENTS n/12"), floating agent
// pills with toggle widget, scroll reveals, counters, navigation.

(function () {
  "use strict";
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const year = new Date().getFullYear();
  ["year", "bootYear"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = year;
  });

  /* ---------- boot loader ---------- */
  const preloader = document.getElementById("preloader");
  const bootCount = document.getElementById("bootCount");

  function finishLoading() {
    if (preloader) {
      preloader.classList.add("done");
      setTimeout(() => preloader.remove(), 950);
    }
    document.body.classList.remove("is-loading");
    document.body.classList.add("loaded");
    document.dispatchEvent(new CustomEvent("portfolio-loaded"));
  }

  document.body.classList.add("is-loading");
  if (reducedMotion || !preloader) {
    finishLoading();
  } else {
    let count = 0;
    const timer = window.setInterval(() => {
      count = Math.min(count + (Math.random() > 0.5 ? 2 : 1), 12);
      if (bootCount) bootCount.textContent = String(count).padStart(2, "0") + "/12";
      if (count >= 12) {
        window.clearInterval(timer);
        window.setTimeout(finishLoading, 220);
      }
    }, 105);
    // Safety: never trap the user behind the loader.
    window.setTimeout(() => {
      if (document.body.classList.contains("is-loading")) finishLoading();
    }, 3500);
  }

  /* ---------- mobile nav ---------- */
  const menuToggle = document.getElementById("menuToggle");
  const nav = document.getElementById("nav");
  if (menuToggle && nav) {
    menuToggle.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      menuToggle.setAttribute("aria-expanded", String(open));
    });
    nav.querySelectorAll("a").forEach((link) =>
      link.addEventListener("click", () => {
        nav.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      })
    );
  }

  /* ---------- scroll progress ---------- */
  const progressBar = document.getElementById("scrollProgress");
  function updateProgress() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const pct = max > 0 ? (window.scrollY / max) * 100 : 0;
    if (progressBar) progressBar.style.width = pct + "%";
  }
  window.addEventListener("scroll", updateProgress, { passive: true });
  updateProgress();

  /* ---------- reveal on scroll + counters ---------- */
  function animateCount(el) {
    const target = parseInt(el.dataset.count, 10) || 0;
    if (reducedMotion) {
      el.textContent = String(target).padStart(2, "0");
      return;
    }
    const start = performance.now();
    const dur = 900;
    (function tick(now) {
      const p = Math.min((now - start) / dur, 1);
      el.textContent = String(Math.round(target * (1 - Math.pow(1 - p, 3)))).padStart(2, "0");
      if (p < 1) requestAnimationFrame(tick);
    })(start);
  }

  function runCounters(root) {
    root.querySelectorAll("[data-count]").forEach((n) => {
      if (!n.dataset.counted) { n.dataset.counted = "1"; animateCount(n); }
    });
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      if (gatedEls.has(entry.target)) { // hidden until the cursor drag-reveals it
        observer.unobserve(entry.target);
        return;
      }
      entry.target.classList.add("visible");
      entry.target.querySelectorAll("[data-count]").forEach(animateCount);
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach((el) => observer.observe(el));

  /* ---------- floating agents: wander + toggle ---------- */
  const layer = document.getElementById("agentsLayer");
  const pills = layer ? Array.from(layer.querySelectorAll(".agent-pill")) : [];
  const toggleBtn = document.getElementById("agentsToggle");
  const agentsState = document.getElementById("agentsState");
  const agentCount = document.getElementById("agentCount");
  let cursorAgents = [];
  let tourActive = false;
  let tourRunId = 0;
  let lastRevealEl = null;
  const portraitEl = document.querySelector(".hero-portrait");
  let tiltTX = 0, tiltTY = 0, tiltX = 0, tiltY = 0;
  let activeDragCount = 0;
  const draggingEls = new Set();
  let dragQueue = [];
  let dragAbortRequested = false;
  let leadCursorIdx = 0;

  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      const off = document.body.classList.toggle("agents-off");
      toggleBtn.textContent = off ? "OFF" : "ON";
      toggleBtn.setAttribute("aria-pressed", String(!off));
      if (agentsState) agentsState.textContent = off ? "⏻ AGENTS OFF" : "⏻ AGENTS ON";
      if (agentCount) agentCount.textContent = off ? "0" : "12";
      if (off) {
        dragAbortRequested = true;
        cancelTour();
        ungateCandidates(true); // never leave sections hidden
      } else {
        gateCandidates();
        cursorAgents.forEach((a) => { a.hold = null; a.paused = false; pickTarget(a); });
      }
    });
  }

  // Neat cursor motion (like the reference video): each colourful
  // cursor glides smoothly to a point, decelerates as it arrives,
  // "clicks" (ripple + label pop, sometimes a new label), pauses to
  // look around, then glides to the next point. Steering with a
  // smoothed velocity keeps the movement calm — no jitter, no bobbing.
  const cursorEls = layer ? Array.from(layer.querySelectorAll(".agent-cursor")) : [];
  const VERBS = ["Reviewing", "Typing", "Building", "Testing", "Shipping", "Deploying", "Debugging", "Designing", "Learning", "Layout"];

  function pickTarget(a) {
    const W = window.innerWidth, H = window.innerHeight;
    const minX = 24, maxX = Math.max(minX + 40, W - 150);
    const minY = 92, maxY = Math.max(minY + 40, H - 120);
    // Mostly stay in this agent's quadrant (keeps cursors spread out
    // and neat); sometimes wander anywhere on screen.
    const anywhere = Math.random() < 0.3;
    const qx = anywhere ? 0 : a.zone.x * W * 0.5;
    const qy = anywhere ? 0 : a.zone.y * H * 0.5;
    const qw = anywhere ? W : W * 0.5;
    const qh = anywhere ? H : H * 0.5;
    let tx = a.x, ty = a.y;
    for (let tries = 0; tries < 14; tries++) {
      tx = qx + minX + Math.random() * Math.max(60, qw - minX - 120);
      ty = qy + minY * (anywhere ? 1 : 0.4) + Math.random() * Math.max(60, qh - 210);
      tx = Math.min(Math.max(tx, minX), maxX);
      ty = Math.min(Math.max(ty, minY), maxY);
      const d = Math.hypot(tx - a.x, ty - a.y);
      if (d > Math.min(260, W * 0.28) || tries === 13) break;
    }
    a.tx = tx; a.ty = ty;
  }

  function clickCursor(a) {
    a.el.classList.remove("clicking");
    void a.el.offsetWidth; // restart CSS animations
    a.el.classList.add("clicking");
    window.setTimeout(() => a.el.classList.remove("clicking"), 600);
    // Often the agent "does" something new at each stop.
    if (a.label && Math.random() < 0.65) {
      a.verbIdx = (a.verbIdx + 1 + Math.floor(Math.random() * 3)) % VERBS.length;
      a.label.textContent = VERBS[a.verbIdx];
    }
  }

  /* ---------- agent tour: reveal the page like the video ----------
     After loading, the agents take over: a lead cursor moves to each
     section, a selection box is drawn around it (Figma-style, moving
     from element to element), inspector cursors gather on it and
     click around, then the page auto-scrolls to the next section —
     the free cursors drift down with the scroll, revealing the page.
     Any real user scroll / click / keypress hands control back. */
  // Pool of selection boxes so several agents can drag-reveal in parallel.
  const revealBoxes = [];
  (function buildRevealBoxes() {
    const first = document.getElementById("revealBox");
    if (!first) return;
    revealBoxes.push({ el: first, tag: first.querySelector(".reveal-tag"), busy: false });
    for (let i = 1; i < 6; i++) {
      const clone = first.cloneNode(true);
      clone.removeAttribute("id");
      const t = clone.querySelector(".reveal-tag");
      if (t) t.removeAttribute("id");
      document.body.appendChild(clone);
      revealBoxes.push({ el: clone, tag: t, busy: false });
    }
  })();
  const revealBox = revealBoxes.length ? revealBoxes[0].el : null;
  const revealTag = revealBoxes.length ? revealBoxes[0].tag : null;
  const sleep = (ms) => new Promise((r) => window.setTimeout(r, ms));

  function hideRevealBox() {
    revealBoxes.forEach((b) => {
      b.el.classList.remove("show", "anim");
      b.busy = false;
    });
  }

  function cancelTour() {
    tourRunId++;
    tourActive = false;
    lastRevealEl = null; // manual-scroll reveal may re-trigger right away
    cursorAgents.forEach((a) => { a.hold = null; });
    hideRevealBox();
  }

  function showRevealBox(el, tag) {
    if (!revealBox || !el) return;
    const r = el.getBoundingClientRect();
    revealBox.classList.remove("anim");
    revealBox.style.top = (r.top + window.scrollY) + "px";
    revealBox.style.left = (r.left + window.scrollX) + "px";
    revealBox.style.width = r.width + "px";
    revealBox.style.height = r.height + "px";
    if (revealTag) revealTag.textContent = tag || "AGENT";
    void revealBox.offsetWidth; // restart transition from old spot
    revealBox.classList.add("anim", "show");
  }

  function sendInspectors(el, stepIdx, exclude) {
    cursorAgents.forEach((a) => { a.hold = null; });
    const visible = cursorAgents.filter(
      (a) => a !== exclude && !a.hidden
    );
    if (!visible.length) return;
    const r = el.getBoundingClientRect();
    const W = window.innerWidth, H = window.innerHeight;
    const fracs = [[0.06, 0.14], [0.93, 0.28], [0.5, 0.9], [0.16, 0.82]];
    const hold = { x: r.left, y: r.top, w: r.width, h: r.height };
    [0, 3, 6, 8].forEach((off, k) => {
      const a = visible[(stepIdx + off) % visible.length];
      if (!a) return;
      const f = fracs[k % fracs.length];
      a.hold = hold;
      a.tx = Math.min(Math.max(r.left + r.width * f[0], 24), W - 150);
      a.ty = Math.min(Math.max(r.top + r.height * f[1], 92), H - 120);
      a.paused = false;
    });
  }

  async function runTour() {
    if (!cursorAgents.length || reducedMotion) return;
    const my = ++tourRunId;
    tourActive = true;
    let steps = [];
    const push = (sel, tag, block, noScroll) => {
      const el = typeof sel === "string" ? document.querySelector(sel) : sel;
      if (el) steps.push({ el: el, tag: tag, block: block, noScroll: !!noScroll });
    };
    push(".hero-copy", "AGENT · HERO", "center", true);
    push(".hero-portrait", "AGENT · PORTRAIT", "center", true);
    push(".hero-stats", "AGENT · STATS", "center", true);
    push(".work .section-head", "SELECTED WORK", "start");
    Array.prototype.forEach.call(document.querySelectorAll(".project-card"), (el, i) => {
      push(el, "PROJECT 0" + (i + 1), "center");
    });
    push(".track-title", "TRACK RECORD", "start");
    push(".track-rows", "THE JOURNEY", "center");
    push("#about .big-title", "ABOUT", "start");
    push(".about-copy", "INTRO", "center");
    push(".quote-card", "PRINCIPLE", "center");
    push("#contact .big-title", "CONTACT", "start");
    push(".contact-links", "SAY HELLO", "center");

    // If the visitor already scrolled before the tour started, begin
    // from where they are instead of yanking them back to the top.
    if (window.scrollY > 80) {
      steps = steps.filter((s) => s.el.getBoundingClientRect().bottom > 120);
    }

    for (let i = 0; i < steps.length; i++) {
      if (my !== tourRunId) return;
      const step = steps[i];
      const el = step.el;
      if (el.classList.contains("reveal")) el.classList.add("visible");
      if (!step.noScroll) {
        const r = el.getBoundingClientRect();
        const visibleNow = r.top >= 84 && r.bottom <= window.innerHeight;
        if (!visibleNow) {
          hideElement(el); // hidden until the lead cursor drag-reveals it
          el.scrollIntoView({ behavior: "smooth", block: step.block || "center" });
          await sleep(850); // let the page (and cursors) travel down
        } else {
          await sleep(200);
        }
      } else {
        await sleep(250);
      }
      if (my !== tourRunId) return;
      // The lead cursor drags a small selection open to reveal it.
      await dragReveal(el, step.tag, {
        dwell: 300,
        shouldAbort: () => my !== tourRunId || agentsOff(),
      });
      if (my !== tourRunId) return;
    }
    if (my === tourRunId) {
      hideRevealBox();
      cursorAgents.forEach((a) => { a.hold = null; });
      tourActive = false;
    }
  }

  function startTour() {
    if (document.body.classList.contains("agents-off")) return;
    runTour().catch(() => {});
  }

  // Hero opening (like the video): after loading, a cursor drag-reveals
  // the hero copy, portrait and stats in turn — no scrolling involved.
  // Any user scroll/input instantly hands control back.
  function startHeroReveal() {
    if (reducedMotion || agentsOff() || window.scrollY > 80) return;
    const seq = [
      [".hero-copy", "AGENT · HERO"],
      [".hero-portrait", "AGENT · PORTRAIT"],
      [".hero-stats", "AGENT · STATS"],
    ];
    (async () => {
      await sleep(450);
      for (const [sel, tag] of seq) {
        if (dragAbortRequested || agentsOff() || window.scrollY > 120) return;
        const el = document.querySelector(sel);
        if (!el) continue;
        lastRevealEl = el;
        if (draggedEls.has(el)) continue;
        await dragReveal(el, tag, {
          dwell: 150,
          shouldAbort: () => dragAbortRequested || agentsOff(),
        });
        if (dragAbortRequested) return;
      }
    })().catch(() => {});
  }
  document.addEventListener("portfolio-loaded", () => {
    window.setTimeout(startHeroReveal, 500);
  });

  // NOTE: no auto-tour / auto-scroll. The page NEVER scrolls itself —
  // drag-reveals run only when the visitor scrolls manually (see the
  // scroll-driven reveal below). startTour() is kept for manual use
  // via console (startTour()) but is not wired to page load.
  // Real user input always wins over the tour.
  ["wheel", "touchstart", "keydown"].forEach((type) => {
    window.addEventListener(type, () => {
      if (tourActive) cancelTour();
      // Scrolling no longer aborts drags — they are document-anchored
      // and finish while you scroll, so sections appear on first try.
    }, { passive: true });
  });
  window.addEventListener("pointerdown", (e) => {
    if (tourActive && !(e.target.closest && e.target.closest("#agentsWidget"))) cancelTour();
  }, { passive: true });

  /* ---------- manual-scroll reveal ----------
     When YOU scroll down (tour stopped), the agents don't just drift:
     the moment your scroll settles, they rush to the newly revealed
     element, draw the selection box around it, gather on it, click
     and highlight it — exactly the video behaviour, scroll-driven. */
  const REVEAL_CANDIDATES = [];
  // Gated sections stay HIDDEN (observer skips them) until a cursor
  // drag-reveals them — so a section never shows before its drag.
  const gatedEls = new Set();
  const draggedEls = new Set(); // already drag-revealed on this visit to the viewport
  function gateCandidates() {
    if (reducedMotion) return;
    REVEAL_CANDIDATES.forEach((c) => gatedEls.add(c.el));
  }
  function ungateCandidates(show) {
    gatedEls.forEach((el) => {
      if (show) {
        el.style.removeProperty("opacity");
        el.style.removeProperty("filter");
        el.style.removeProperty("clip-path");
        el.classList.add("visible");
      }
    });
    gatedEls.clear();
    draggedEls.clear();
  }
  [[".hero-copy", "AGENT · HERO"], [".hero-portrait", "AGENT · PORTRAIT"],
   [".hero-stats", "AGENT · STATS"],
   [".work .section-head", "SELECTED WORK"],
   [".track-title", "TRACK RECORD"], [".track-rows", "THE JOURNEY"],
   ["#about .big-title", "ABOUT"], [".about-copy", "INTRO"],
   [".quote-card", "PRINCIPLE"], [".contact .eyebrow", "CONTACT"],
   ["#contact .big-title", "LET'S WORK TOGETHER"],
   [".contact-links", "SAY HELLO"], [".all-projects", "MORE WORK"]].forEach(([sel, tag]) => {
    const raw = document.querySelector(sel);
    if (!raw) return;
    const el = raw.closest(".reveal") || raw; // reveal the gating wrapper itself
    if (!REVEAL_CANDIDATES.some((c) => c.el === el)) {
      REVEAL_CANDIDATES.push({ el: el, tag: tag });
    }
  });
  document.querySelectorAll(".project-card").forEach((el, i) => {
    REVEAL_CANDIDATES.push({ el: el, tag: "PROJECT 0" + (i + 1) });
  });
  REVEAL_CANDIDATES.sort((a, b) => {
    const ah = a.el.getBoundingClientRect().top + window.scrollY;
    const bh = b.el.getBoundingClientRect().top + window.scrollY;
    return ah - bh;
  });
  gateCandidates();

  let revealTimer = null;
  function revealInView() {
    if (tourActive || reducedMotion) return;
    if (document.body.classList.contains("agents-off")) return;
    if (!cursorAgents.length) return;
    const vh = window.innerHeight;
    let best = null;
    for (const c of REVEAL_CANDIDATES) {
      const r = c.el.getBoundingClientRect();
      // Safety sweep: gated sections scrolled past above the viewport
      // must never stay invisible — show them instantly.
      if (gatedEls.has(c.el) && r.bottom < 90) {
        restoreElement(c.el);
        runCounters(c.el);
        gatedEls.delete(c.el);
        draggedEls.delete(c.el);
        continue;
      }
      if (!best && !draggedEls.has(c.el) && !draggingEls.has(c.el) && r.top < vh * 0.82 && r.bottom > 140) best = c;
    }
    if (!best || best.el === lastRevealEl) return;
    lastRevealEl = best.el;
    dragReveal(best.el, best.tag, {
      dwell: 150,
      shouldAbort: () => dragAbortRequested || agentsOff(),
    });
  }

  window.addEventListener("scroll", () => {
    if (tourActive) return; // the tour drives the box while it runs
    window.clearTimeout(revealTimer);
    revealTimer = window.setTimeout(revealInView, 90); // almost immediate; guards do the rest
  }, { passive: true });

  // Periodic safety sweep: gated sections scrolled past above the
  // viewport are shown instantly, so nothing can ever stay invisible
  // (e.g. jumping straight to the bottom with the scrollbar/End key).
  function sweepGatedPast() {
    if (reducedMotion) return;
    REVEAL_CANDIDATES.forEach((c) => {
      if (!gatedEls.has(c.el)) return;
      if (c.el.getBoundingClientRect().bottom < 90) {
        restoreElement(c.el);
        runCounters(c.el);
        gatedEls.delete(c.el);
        draggedEls.delete(c.el);
      }
    });
  }
  window.setInterval(sweepGatedPast, 1200);

  // Fire drag-reveals the MOMENT a gated section enters the viewport
  // (no settle wait), several in parallel — projects appear first try.
  const gateObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      gateObserver.unobserve(el);
      if (reducedMotion || agentsOff() || draggedEls.has(el) || draggingEls.has(el)) return;
      const cand = REVEAL_CANDIDATES.find((c) => c.el === el);
      const idx = cand ? REVEAL_CANDIDATES.indexOf(cand) : 0;
      window.setTimeout(() => {
        if (!draggedEls.has(el) && !draggingEls.has(el)) {
          dragReveal(el, cand ? cand.tag : "AGENT", {
            dwell: 150,
            shouldAbort: () => dragAbortRequested || agentsOff(),
          });
        }
      }, Math.min(180, (idx % 6) * 35));
    });
  }, { threshold: 0.05, rootMargin: "0px 0px -6% 0px" });
  REVEAL_CANDIDATES.forEach((c) => {
    if (c.el.classList.contains("reveal")) gateObserver.observe(c.el);
  });

  /* ---------- drag-to-reveal (the core behaviour from the video) ----------
     A lead agent cursor travels to the element's top-left corner,
     starts a TINY selection box there and DRAGS it open to the
     bottom-right corner. The element itself is hidden behind a clip
     that follows the box, so the page content is literally revealed
     by the drag. Inspector cursors gather on the element as it opens. */
  function agentsOff() {
    return document.body.classList.contains("agents-off");
  }

  function hideElement(el) {
    el.classList.remove("visible");
    el.style.setProperty("opacity", "0", "important");
    el.style.clipPath = "inset(0 100% 100% 0)";
  }

  function restoreElement(el) {
    el.style.removeProperty("opacity");
    el.style.removeProperty("filter");
    el.style.removeProperty("clip-path");
    el.classList.add("visible");
  }

  function pickLead(x, y) {
    const vis = cursorAgents.filter(
      (a) => !a.hidden
    );
    if (!vis.length) return null;
    // Nearest cursor does the dragging, so it arrives quickly.
    let best = vis[0], bestD = Infinity;
    vis.forEach((a) => {
      const d = Math.hypot(a.x - x, a.y - y);
      if (d < bestD) { bestD = d; best = a; }
    });
    leadCursorIdx++;
    return best;
  }

  // Loop-integrated point waits: resolved by the main rAF loop, so no
  // polling timers and no extra frame lag between lines.
  let pointWaiters = [];
  function waitForPoint(a, x, y, timeout, shouldAbort) {
    return new Promise((resolve) => {
      pointWaiters.push({
        a: a, docX: x + window.scrollX, docY: y + window.scrollY,
        t0: performance.now(),
        timeout: timeout, shouldAbort: shouldAbort, res: resolve,
      });
    });
  }
  function processPointWaiters() {
    if (!pointWaiters.length) return;
    pointWaiters = pointWaiters.filter((w) => {
      if (w.shouldAbort()) { w.res(false); return false; }
      const tx = w.docX - window.scrollX, ty = w.docY - window.scrollY;
      if (Math.hypot(w.a.x - tx, w.a.y - ty) < 22) { w.res(true); return false; }
      if (performance.now() - w.t0 > w.timeout) { w.res(false); return false; }
      return true;
    });
  }

  // Text lines of an element (one rect per rendered line).
  function getLineRects(el) {
    try {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = Array.from(range.getClientRects()).filter(
        (r) => r.width > 24 && r.height > 7
      );
      range.detach();
      const seen = new Set();
      const lines = [];
      rects.forEach((r) => {
        const key = Math.round(r.top / 6);
        if (seen.has(key)) return;
        seen.add(key);
        lines.push({ x: r.left, y: r.top, w: r.width, h: r.height });
      });
      lines.sort((a, b) => a.y - b.y || a.x - b.x);
      // Merge short lines (numbers, tags, links) into neighbouring
      // lines so we drag fewer, bigger selections — much faster.
      const merged = [];
      for (const line of lines) {
        const last = merged[merged.length - 1];
        if (last && last._short) {
          last.h = (line.y + line.h) - last.y;
          last.w = Math.max(last.w, line.w);
          last.x = Math.min(last.x, line.x);
          delete last._short;
        } else if (last && line.w < 240) {
          last.h = (line.y + line.h) - last.y;
          last.w = Math.max(last.w, line.w);
        } else {
          if (line.w < 240) line._short = true;
          merged.push(line);
        }
      }
      merged.forEach((l) => delete l._short);
      return merged.slice(0, 10);
    } catch (e) {
      return [];
    }
  }

  // One line-drag, driven by the main glide rAF loop (processActiveDrag)
  // so there is only ever ONE animation loop running — lag-free.
  // No per-frame blur/filter writes; clip + opacity only.
  let activeDrags = [];
  function startLineDrag(lead, origin, end, el, rect, lineBottomRel, lineH, baseProgress, totalLines, shouldAbort, timeout) {
    return new Promise((resolve) => {
      activeDrags.push({
        lead: lead, origin: origin, end: end, el: el, rect: rect, box: null,
        lineBottomRel: lineBottomRel, lineH: lineH,
        baseProgress: baseProgress, totalLines: totalLines,
        shouldAbort: shouldAbort, resolve: resolve,
        t0: performance.now(), timeout: timeout,
      });
    });
  }

  function startDiagDrag(lead, origin, end, el, rect, box, shouldAbort, timeout) {
    return new Promise((resolve) => {
      activeDrags.push({
        mode: "diag", box: box || null,
        lead: lead, origin: origin, end: end, el: el, rect: rect,
        rectDocX: rect.left + window.scrollX,
        rectDocY: rect.top + window.scrollY,
        shouldAbort: shouldAbort, resolve: resolve,
        t0: performance.now(), timeout: timeout,
      });
    });
  }

  function processActiveDrag() {
    if (!activeDrags.length) return;
    for (const D of [...activeDrags]) {
      const lead = D.lead;
      let done = false, ok = true;
      let endX = D.end.x, endY = D.end.y;
      if (D.mode === "diag") {
        // Document-anchored corner: follows the element while scrolling.
        endX = D.rectDocX + D.rect.width - 14 - window.scrollX;
        endY = D.rectDocY + D.rect.height - 14 - window.scrollY;
        lead.tx = endX; lead.ty = endY;
      }
      const endDist = Math.hypot(lead.x - endX, lead.y - endY);
      if (D.shouldAbort()) { done = true; ok = false; }
      else if (endDist < 20) { done = true; }
      else if (performance.now() - D.t0 > D.timeout) { done = true; ok = endDist < 80; }
      if (D.mode === "diag") {
        // ONE drag reveals the whole element: box grows diagonally from
        // the origin corner to the cursor; clip follows the box exactly.
        const originVpX = D.rectDocX + 8 - window.scrollX;
        const originVpY = D.rectDocY + 8 - window.scrollY;
        const bw = Math.max(16, lead.x - originVpX + 10);
        const bh = Math.max(12, lead.y - originVpY + 10);
        if (D.box) {
          D.box.style.width = bw + "px";
          D.box.style.height = bh + "px";
        }
        D.el.style.clipPath =
          "inset(0 " + Math.max(0, D.rect.width - bw) + "px " +
          Math.max(0, D.rect.height - bh) + "px 0)";
        const pw = D.rect.width ? Math.min(1, bw / D.rect.width) : 1;
        const ph = D.rect.height ? Math.min(1, bh / D.rect.height) : 1;
        D.el.style.setProperty("opacity", String(0.15 + 0.85 * ((pw + ph) / 2)), "important");
      } else {
        const bw = Math.max(14, lead.x - D.origin.x + 10);
        if (D.box) D.box.style.width = bw + "px";
        const clipRight = Math.max(0, D.rect.width - (lead.x - D.rect.left));
        const clipBottom = Math.max(0, D.rect.height - D.lineBottomRel);
        D.el.style.clipPath =
          "inset(0 " + clipRight + "px " + clipBottom + "px 0)";
        const span = Math.max(1, D.end.x - D.origin.x);
        const lineP = Math.min(1, Math.max(0, (lead.x - D.origin.x) / span));
        const p = D.baseProgress + (1 / D.totalLines) * lineP;
        D.el.style.setProperty("opacity", String(0.15 + 0.85 * p), "important");
      }
      if (done) {
        activeDrags = activeDrags.filter((x) => x !== D);
        D.resolve(ok);
      }
    }
  }

  async function performDragReveal(el, tag, opts) {
    opts = opts || {};
    const shouldAbort = opts.shouldAbort || (() => false);
    const rect = el.getBoundingClientRect();
    if (rect.bottom < 84 || rect.top > window.innerHeight) { restoreElement(el); return false; }
    const W = window.innerWidth, H = window.innerHeight;
    const origin = {
      x: Math.min(Math.max(rect.left + 8, 24), W - 150),
      y: Math.min(Math.max(rect.top + 8, 92), H - 120),
    };
    const end = {
      x: Math.min(Math.max(rect.right - 14, origin.x + 60), W - 150),
      y: Math.min(Math.max(rect.bottom - 14, origin.y + 50), H - 120),
    };
    let lead = pickLead(origin.x, origin.y);
    if (!lead) { restoreElement(el); return false; }
    hideElement(el);
    cursorAgents.forEach((a) => { if (a !== lead) a.hold = null; });
    let aborted = false;
    let slot = null;
    let box = null;
    try {
      // ONE drag reveals the whole element: the nearest cursor goes to
      // the top-left corner, starts a tiny selection there, then drags
      // it open to the bottom-right in a single fast motion.
      lead.hold = null;
      lead.tx = origin.x; lead.ty = origin.y; lead.paused = false;
      lead.fastDrag = true;
      const d0 = Math.hypot(lead.x - origin.x, lead.y - origin.y);
      lead.speed = Math.min(2600, Math.max(900, d0 / 0.14));
      const okO = await waitForPoint(lead, origin.x, origin.y, 1800, shouldAbort);
      const nearOrigin = Math.hypot(lead.x - origin.x, lead.y - origin.y) < 90;
      if ((!okO && !nearOrigin) || shouldAbort()) {
        aborted = true;
      } else {
        slot = revealBoxes.find((b) => !b.busy) || revealBoxes[0] || null;
        if (slot) slot.busy = true;
        box = slot ? slot.el : null;
        clickCursor(lead);
        if (box) {
          box.classList.remove("anim");
          box.style.left = (origin.x + window.scrollX) + "px";
          box.style.top = (origin.y + window.scrollY) + "px";
          box.style.width = "16px";
          box.style.height = "12px";
          if (slot.tag) slot.tag.textContent = tag || "AGENT";
          void box.offsetWidth;
          box.classList.add("show");
        }
        sendInspectors(el, leadCursorIdx, lead);
        const dragDist = Math.hypot(end.x - origin.x, end.y - origin.y);
        lead.speed = Math.min(2600, Math.max(900, dragDist / 0.45));
        lead.tx = end.x; lead.ty = end.y; lead.paused = false;
        const okD = await startDiagDrag(lead, origin, end, el, rect, box, shouldAbort, 1800);
        if (!okD || shouldAbort()) aborted = true;
      }
    } finally {
      cursorAgents.forEach((a) => {
        a.speed = a.baseSpeed || a.speed;
        a.fastDrag = false;
      });
    }
    if (aborted) {
      restoreElement(el);
      if (slot) { slot.el.classList.remove("show", "anim"); slot.busy = false; }
      lead.hold = null;
      return false;
    }
    // 4) Arrived: snap box to the element, finish the reveal, stay to inspect.
    clickCursor(lead);
    if (box) {
      box.classList.add("anim");
      box.style.width = rect.width + "px";
      box.style.height = rect.height + "px";
    }
    el.style.clipPath = "inset(0 0 0 0)";
    el.style.setProperty("opacity", "1", "important");
    runCounters(el);
    window.setTimeout(() => restoreElement(el), 120);
    el.classList.add("agent-highlight");
    window.setTimeout(() => el.classList.remove("agent-highlight"), 1750);
    lead.hold = { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
    if (opts.dwell) await sleep(opts.dwell);
    if (!tourActive && slot) {
      const s = slot;
      window.setTimeout(() => { s.el.classList.remove("show", "anim"); s.busy = false; }, 900);
    } else if (slot) {
      slot.busy = false;
    }
    return true;
  }

  // Parallel drags: up to 4 elements reveal at once (one box + one
  // lead cursor each), so a whole viewport of projects appears fast.
  async function dragReveal(el, tag, opts) {
    if (!el || draggingEls.has(el)) return;
    if (activeDragCount >= 6) { dragQueue.push({ el: el, tag: tag, opts: opts }); return; }
    draggingEls.add(el);
    activeDragCount++;
    dragAbortRequested = false;
    try {
      const ok = await performDragReveal(el, tag, opts);
      if (ok) draggedEls.add(el); else draggedEls.delete(el);
    } finally {
      draggingEls.delete(el);
      activeDragCount--;
      dragAbortRequested = false;
      while (dragQueue.length && activeDragCount < 6) {
        const q = dragQueue.shift();
        if (!draggedEls.has(q.el) && !draggingEls.has(q.el)) {
          dragReveal(q.el, q.tag, q.opts);
          break;
        }
      }
      if (!tourActive) window.setTimeout(() => revealInView(), 200);
    }
  }

  if (!reducedMotion && cursorEls.length) {
    const agents = cursorEls.map((el, i) => {
      const cs = window.getComputedStyle(el);
      const fx = parseFloat(cs.getPropertyValue("--x")) || 50;
      const fy = parseFloat(cs.getPropertyValue("--y")) || 40;
      el.style.left = "0px";
      el.style.top = "0px";
      const a = {
        el: el,
        label: el.querySelector(".cursor-label"),
        x: (fx / 100) * window.innerWidth,
        y: (fy / 100) * window.innerHeight,
        vx: 0, vy: 0, tx: 0, ty: 0,
        speed: 110 + Math.random() * 60, // px per second, fast glide
        hidden: window.getComputedStyle(el).display === "none", // cached; refreshed on resize only
        pauseUntil: performance.now() + 400 + i * 260, // stagger starts
        paused: true,
        zone: { x: i % 2, y: Math.floor(i / 2) % 2 },
        verbIdx: i % VERBS.length,
        hold: null, // set by the tour while inspecting an element
      };
      pickTarget(a);
      a.paused = false; // first glide begins right away
      a.pauseUntil = 0;
      a.baseSpeed = a.speed;
      return a;
    });
    cursorAgents = agents;

    // Sparkle trail pool (recycled nodes — no allocation in the loop)
    const sparkles = [];
    for (let i = 0; i < 36; i++) {
      const wrap = document.createElement("span");
      wrap.className = "sparkle";
      const inner = document.createElement("i");
      wrap.appendChild(inner);
      layer.appendChild(wrap);
      sparkles.push({ wrap: wrap, inner: inner });
    }
    let sparkleIdx = 0;
    agents.forEach((a) => {
      try { a.color = window.getComputedStyle(a.el).getPropertyValue("--c").trim() || "#f04b22"; }
      catch (e) { a.color = "#f04b22"; }
      a._trail = 0;
    });
    function spawnSparkle(a) {
      const sp = sparkles[sparkleIdx++ % sparkles.length];
      sp.wrap.style.transform = "translate(" + (a.x - 4) + "px," + (a.y - 4) + "px)";
      sp.inner.style.background = a.color;
      sp.wrap.classList.remove("go");
      void sp.wrap.offsetWidth;
      sp.wrap.classList.add("go");
    }

    let last = performance.now();
    let rafId = null;
    function glide(now) {
      const dtMs = Math.min(now - last, 100); // clamp tab-switch jumps, stay real-time at low fps
      last = now;
      const dt = dtMs / 1000;
      processPointWaiters();
      const off = document.body.classList.contains("agents-off");
      if (!off) {
        // (drag box/clip updates run inside this same loop below)
        agents.forEach((a) => {
          if (a.hidden) return; // cached visibility — no style reads in the loop
          if (a.paused) {
            if (now >= a.pauseUntil) {
              a.paused = false;
              if (a.hold) {
                // Tour inspector: stay around the revealed element.
                const r = a.hold;
                a.tx = Math.min(Math.max(r.x + 18 + Math.random() * Math.max(30, r.w - 36), 24), window.innerWidth - 150);
                a.ty = Math.min(Math.max(r.y + 16 + Math.random() * Math.max(24, r.h - 32), 92), window.innerHeight - 120);
              } else {
                pickTarget(a);
              }
            }
            return;
          }
          const dx = a.tx - a.x, dy = a.ty - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 5) {
            a.paused = true;
            a.pauseUntil = now + 500 + Math.random() * 900;
            a.vx = 0; a.vy = 0;
            clickCursor(a);
            return;
          }
          // Arrive easing: full speed far away, gentle near the point.
          // Dragging cursors skip the slow crawl (constant fast speed).
          const arrive = a.fastDrag
            ? (dist < 45 ? Math.max(0.45, dist / 45) : 1)
            : Math.min(1, Math.max(0.14, dist / 160));
          const dvx = (dx / dist) * a.speed * arrive;
          const dvy = (dy / dist) * a.speed * arrive;
          const smooth = 1 - Math.exp(-dtMs / 110); // silky velocity blend
          a.vx += (dvx - a.vx) * smooth;
          a.vy += (dvy - a.vy) * smooth;
          a.x += a.vx * dt;
          a.y += a.vy * dt;
          a.el.style.transform =
            "translate3d(" + a.x.toFixed(1) + "px," + a.y.toFixed(1) + "px,0)";
          a._trail += dtMs;
          if (a._trail > 120 && Math.hypot(a.vx, a.vy) > 35) { a._trail = 0; spawnSparkle(a); }
        });
        processActiveDrag();
        if (portraitEl) {
          tiltX += (tiltTX - tiltX) * 0.06;
          tiltY += (tiltTY - tiltY) * 0.06;
          portraitEl.style.transform =
            "perspective(900px) rotateY(" + (tiltX * 7).toFixed(2) + "deg) rotateX(" + (-tiltY * 5).toFixed(2) + "deg)";
        }
      } else if (activeDrags.length) {
        const ds = activeDrags;
        activeDrags = [];
        ds.forEach((D) => D.resolve(false));
      }
      // While agents are OFF, poll slowly instead of spinning rAF.
      rafId = off
        ? window.setTimeout(() => { last = performance.now(); rafId = requestAnimationFrame(glide); }, 250)
        : requestAnimationFrame(glide);
    }
    rafId = requestAnimationFrame(glide);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) cancelAnimationFrame(rafId);
      else { last = performance.now(); rafId = requestAnimationFrame(glide); }
    });
    window.addEventListener("resize", () => {
      agents.forEach((a) => {
        a.hidden = window.getComputedStyle(a.el).display === "none";
        a.x = Math.min(a.x, window.innerWidth - 60);
        a.y = Math.min(Math.max(a.y, 92), window.innerHeight - 110);
        if (a.tx > window.innerWidth - 150 || a.ty > window.innerHeight - 120) pickTarget(a);
      });
    });

    // Cursors travel with the scroll (exactly like the video): as the
    // page moves down — by the tour or by the user — free cursors are
    // carried downward in the viewport, then carry on gliding.
    let lastScrollY = window.scrollY;
    window.addEventListener("scroll", () => {
      const y = window.scrollY;
      const dy = y - lastScrollY;
      lastScrollY = y;
      if (document.body.classList.contains("agents-off")) return;
      if (Math.abs(dy) < 3) return;
      const shift = Math.max(-80, Math.min(80, dy * 0.3));
      agents.forEach((a) => {
        if (a.hold && tourActive) return; // inspectors stay on their element
        a.y += shift * 0.35;
        a.ty += shift;
        a.y = Math.min(Math.max(a.y, 92), window.innerHeight - 110);
        if (a.ty < 92 || a.ty > window.innerHeight - 120) pickTarget(a);
      });
    }, { passive: true });
  }

  /* ---------- portrait 3D tilt (targets fed to the glide loop) ---------- */
  if (portraitEl && window.matchMedia("(pointer:fine)").matches && !reducedMotion) {
    window.addEventListener("pointermove", (e) => {
      tiltTX = (e.clientX / window.innerWidth - 0.5) * 2;
      tiltTY = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });
    document.addEventListener("pointerleave", () => { tiltTX = 0; tiltTY = 0; });
  }

  /* ---------- cursor glow (fine pointers only) ---------- */
  const glow = document.querySelector(".cursor-glow");
  if (glow && window.matchMedia("(pointer:fine)").matches && !reducedMotion) {
    window.addEventListener("pointermove", (e) => {
      // transform only (compositor) — no layout/paint thrash from left/top
      glow.style.transform = "translate(" + e.clientX + "px," + e.clientY + "px) translate(-50%,-50%)";
      glow.style.opacity = "1";
    }, { passive: true });
    document.addEventListener("pointerleave", () => { glow.style.opacity = "0"; });
  }

  /* ---------- live GitHub stats (cached 1h, static fallbacks offline) ---------- */
  (function loadGitHubStats() {
    function apply(d) {
      document.querySelectorAll(".gh-repos").forEach((el) => { el.textContent = String(d.repos).padStart(2, "0"); });
      document.querySelectorAll(".gh-stars").forEach((el) => { el.textContent = String(d.stars); });
    }

    // AUTO-ADD future projects: any public repo that is NOT one of the
    // 4 hand-crafted featured cards gets its own card automatically
    // (title, description, language, link) with the same drag-reveal
    // and a case-study popup. Nothing to edit when you push a new repo.
    const FEATURED_REPOS = ["snake-game", "student-marks-predictor", "mern-student-app", "expense-tracker", "code-with-atharva-portfolio", "atharva2565-glitch"];
    // Deployed full-stack repos get a LIVE DEMO link on their auto card + modal.
    const LIVE_URLS = {
      "crud-auth-app": "https://crud-auth-app.onrender.com",
      "url-shortener": "https://url-shortener-z4sg.onrender.com",
    };
    function buildDynamicCards(list) {
      if (!Array.isArray(list)) return;
      const grid = document.querySelector(".project-grid");
      if (!grid) return;
      const existing = new Set(
        Array.prototype.map.call(grid.querySelectorAll(".project-card[data-repo]"), (c) => c.dataset.repo)
      );
      const fresh = list
        .filter((r) => r && r.name && !r.fork && !r.archived &&
          FEATURED_REPOS.indexOf(String(r.name).toLowerCase()) === -1 && !existing.has(r.name))
        .sort((a, b) => new Date(b.updated) - new Date(a.updated))
        .slice(0, 6);
      let num = grid.querySelectorAll(".project-card").length;
      fresh.forEach((repo) => {
        num++;
        const pretty = String(repo.name).replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
        const desc = (repo.description && String(repo.description).trim()) ||
          "A project from my GitHub — open the repo to explore the code.";
        const lang = repo.language ? String(repo.language) : "GitHub";
        const liveUrl = LIVE_URLS[String(repo.name).toLowerCase()] || null;
        const card = document.createElement("article");
        card.className = "project-card reveal auto-card";
        card.dataset.repo = repo.name;
        const visual = document.createElement("div");
        visual.className = "project-visual visual-auto";
        visual.setAttribute("aria-hidden", "true");
        let hue = 0;
        for (let i = 0; i < repo.name.length; i++) hue = (hue * 31 + repo.name.charCodeAt(i)) % 360;
        visual.style.background = "radial-gradient(circle at 60% 40%, hsl(" + hue + " 65% 32%), #0d0d0d 72%)";
        const mono = document.createElement("span");
        mono.className = "visual-mono";
        mono.textContent = pretty.split(" ").slice(0, 2).map((w) => w.charAt(0)).join("").toUpperCase();
        visual.appendChild(mono);
        const body = document.createElement("div");
        body.className = "project-body";
        const numEl = document.createElement("p");
        numEl.className = "project-num";
        numEl.textContent = String(num).padStart(2, "0");
        const h = document.createElement("h3");
        h.textContent = pretty;
        const p = document.createElement("p");
        p.className = "project-desc";
        p.textContent = desc;
        const tags = document.createElement("p");
        tags.className = "project-tags mono";
        const t = document.createElement("span");
        t.textContent = lang.toUpperCase();
        tags.appendChild(t);
        const link = document.createElement("a");
        link.className = "project-link mono";
        link.href = repo.html_url;
        link.target = "_blank";
        link.rel = "noreferrer";
        link.textContent = "VIEW ON GITHUB ↗";
        let liveLink = null;
        if (liveUrl) {
          liveLink = document.createElement("a");
          liveLink.className = "project-link mono live-link";
          liveLink.href = liveUrl;
          liveLink.target = "_blank";
          liveLink.rel = "noreferrer";
          liveLink.textContent = "● LIVE DEMO ↗";
        }
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "case-btn mono";
        btn.textContent = "CASE STUDY +";
        const detailsIdx = PROJECT_DETAILS.length;
        PROJECT_DETAILS.push({
          title: pretty,
          tag: String(num).padStart(2, "0") + " / AUTO-SYNCED FROM GITHUB",
          desc: desc,
          points: [desc, "Source code, README and commit history are in the linked repository."],
          tech: [lang.toUpperCase()],
          link: repo.html_url,
          liveUrl: liveUrl || undefined,
        });
        btn.addEventListener("click", () => openProject(detailsIdx));
        body.appendChild(numEl); body.appendChild(h); body.appendChild(p);
        body.appendChild(tags);
        if (liveLink) body.appendChild(liveLink);
        body.appendChild(link); body.appendChild(btn);
        card.appendChild(visual); card.appendChild(body);
        grid.appendChild(card);
        // Same gated drag-reveal as the featured cards.
        REVEAL_CANDIDATES.push({ el: card, tag: "PROJECT " + String(num).padStart(2, "0") });
        if (!reducedMotion) gatedEls.add(card);
        if (gateObserver) gateObserver.observe(card);
      });
    }

    try {
      const cached = JSON.parse(window.localStorage.getItem("ghStats") || "null");
      if (cached && cached.repos != null && cached.list && Date.now() - cached.t < 3600000) {
        apply(cached);
        buildDynamicCards(cached.list);
        return;
      }
    } catch (e) {}
    if (!window.fetch) return;
    window.fetch("https://api.github.com/users/Atharva2565-glitch")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("gh"))))
      .then(async (user) => {
        let stars = 0;
        let list = [];
        try {
          const reps = await (await window.fetch("https://api.github.com/users/Atharva2565-glitch/repos?per_page=100")).json();
          if (Array.isArray(reps)) {
            stars = reps.reduce((s, r) => s + (r.stargazers_count || 0), 0);
            list = reps.map((r) => ({
              name: r.name, description: r.description, html_url: r.html_url,
              language: r.language, fork: !!r.fork, archived: !!r.archived, updated: r.updated_at,
            }));
          }
        } catch (e) {}
        const data = { repos: user.public_repos, stars: stars, t: Date.now(), list: list };
        try { window.localStorage.setItem("ghStats", JSON.stringify(data)); } catch (e) {}
        apply(data);
        buildDynamicCards(list);
      })
      .catch(() => {}); // keep static fallbacks from the HTML
  })();

  /* ---------- project case-study modal ---------- */
  const PROJECT_DETAILS = [
    {
      title: "Snake Quest",
      tag: "01 / BROWSER GAME",
      desc: "A polished canvas snake game — eat apples, chase the time-limited golden bonus, and climb levels that speed up every five apples. Playable right here in the Play section above.",
      points: ["Levels, golden +50 bonus food and a persistent top-10 leaderboard", "Chill/Classic/Turbo speeds, wall or wrap-around modes, sound effects", "Keyboard (arrows/WASD), swipe and on-screen D-pad controls"],
      tech: ["JAVASCRIPT", "CANVAS", "GAME", "LOCALSTORAGE"],
      link: "https://github.com/Atharva2565-glitch/snake-game",
    },
    {
      title: "Marks Predictor",
      tag: "02 / AI · ML PROJECT (PYTHON)",
      desc: "My first machine-learning project: it predicts a student's final marks from study habits, honestly compares four regressors, and exports its charts and metrics — then runs the exact trained model in a live web demo.",
      points: ["Linear Regression (R² 0.859) beats Ridge, Random Forest and Decision Tree", "Study hours and previous marks dominate feature importance", "Web demo runs the exported model weights in-browser, verified against Python"],
      tech: ["PYTHON", "SCIKIT-LEARN", "PANDAS", "MATPLOTLIB"],
      link: "https://github.com/Atharva2565-glitch/student-marks-predictor",
    },
    {
      title: "MERN Student App",
      tag: "03 / FULL-STACK APPLICATION",
      desc: "A full-stack student manager: React dashboard on the front, Express API in the middle, MongoDB storing the records — rebuilt with stats cards, search/filter/sort, CSV export and a production deploy blueprint.",
      points: ["Full CRUD — add, edit & delete students in React modals", "Dashboard stats, live search, course filter and CSV export", "Deployed live on Render — try it with the button below"],
      tech: ["REACT", "NODE.JS", "EXPRESS", "MONGODB"],
      link: "https://github.com/Atharva2565-glitch/mern-student-app",
      liveUrl: "https://mern-student-app-1.onrender.com",
    },
    {
      title: "Expense Tracker",
      tag: "04 / PERSONAL FINANCE APP",
      desc: "A money dashboard that lives entirely in your browser: track income and expenses, set monthly and per-category budgets, and watch six months of trends. Try it in the Play section above.",
      points: ["Income/expense CRUD with categories, payment methods and notes", "Hand-built canvas charts — income vs expenses bars and a spending donut", "Budgets with progress bars, month/type/search filters and CSV export"],
      tech: ["JAVASCRIPT", "FINANCE", "CANVAS CHARTS", "LOCALSTORAGE"],
      link: "https://github.com/Atharva2565-glitch/expense-tracker",
    },
  ];
  const modal = document.getElementById("projectModal");
  const modalClose = document.getElementById("modalClose");
  function openProject(idx) {
    const d = PROJECT_DETAILS[idx];
    if (!d || !modal) return;
    const vis = document.getElementById("modalVisual");
    const card = document.querySelectorAll(".project-card")[idx];
    const srcVis = card && card.querySelector(".project-visual");
    vis.innerHTML = "";
    if (srcVis) vis.appendChild(srcVis.cloneNode(true));
    document.getElementById("modalTag").textContent = d.tag;
    document.getElementById("modalTitle").textContent = d.title;
    document.getElementById("modalDesc").textContent = d.desc;
    document.getElementById("modalPoints").innerHTML = d.points.map((p) => "<li>" + p + "</li>").join("");
    document.getElementById("modalTags").innerHTML = d.tech.map((t) => "<span>" + t + "</span>").join("");
    const modalLink = document.getElementById("modalLink");
    modalLink.href = d.liveUrl || d.link;
    modalLink.textContent = d.liveUrl ? "TRY THE LIVE DEMO ↗" : "VIEW ON GITHUB ↗";
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    if (modalClose) modalClose.focus();
  }
  function closeProject() {
    if (!modal) return;
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }
  document.querySelectorAll(".case-btn").forEach((btn) => {
    btn.addEventListener("click", () => openProject(parseInt(btn.dataset.project, 10) || 0));
  });
  if (modalClose) modalClose.addEventListener("click", closeProject);
  if (modal) modal.addEventListener("click", (e) => { if (e.target === modal) closeProject(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeProject(); });

  /* ---------- playable demos (Play section) ----------
     Real live apps embedded via iframe. Nothing loads until the
     visitor asks: the placeholder shows the selected demo, tabs
     switch (and load immediately once one demo has been loaded),
     OPEN FULL always works as the fallback, and the frame can go
     fullscreen. The last chosen demo is remembered. */
  (function initDemos() {
    const frame = document.getElementById("demoFrame");
    const iframe = document.getElementById("demoIframe");
    const placeholder = document.getElementById("demoPlaceholder");
    const loading = document.getElementById("demoLoading");
    const loadingText = document.getElementById("demoLoadingText");
    const tabs = Array.prototype.slice.call(document.querySelectorAll(".demo-tab"));
    if (!frame || !iframe || !placeholder || !tabs.length) return;

    const DEMOS = {
      snake: {
        title: "Snake Quest", icon: "\u{1F40D}",
        url: "https://atharva2565-glitch.github.io/snake-game/",
        desc: "The classic snake, upgraded — levels that speed up, golden bonus food, a leaderboard, and touch + keyboard controls.",
        hint: "CLICK INSIDE THE GAME, THEN USE ARROW KEYS / WASD. SPACE = PAUSE.",
      },
      mathlab: {
        title: "Math Lab", icon: "\u{1F9EE}",
        url: "https://atharva2565-glitch.github.io/Calculator/",
        desc: "Not just a calculator — a scientific calculator with history tape, a function grapher, a unit converter, and EMI / GST / SIP finance tools.",
        hint: "TYPE ANYWHERE TO CALCULATE, OR TRY THE GRAPH & FINANCE TABS.",
      },
      marks: {
        title: "Marks Predictor", icon: "\u{1F916}",
        url: "https://atharva2565-glitch.github.io/student-marks-predictor/",
        desc: "My first AI/ML project: add a student's study habits and the trained model instantly predicts their marks — with a grade, a tip, and a per-feature breakdown.",
        hint: "MOVE THE SLIDERS, OR TAP A PRESET, THEN PRESS PREDICT MARKS.",
      },
      expense: {
        title: "Expense Tracker", icon: "\u{1F4B0}",
        url: "https://atharva2565-glitch.github.io/expense-tracker/",
        desc: "A personal-finance dashboard — add income and expenses, set category budgets, and watch monthly charts. Load the demo data and it instantly looks alive.",
        hint: "PRESS “LOAD DEMO DATA”, THEN SWITCH MONTHS OR SET A BUDGET.",
      },
      habit: {
        title: "Habit + Focus Tracker", icon: "\u{1F331}",
        url: "https://atharva2565-glitch.github.io/habit-focus-tracker/",
        desc: "Build daily habits with streaks and a GitHub-style activity heatmap, then focus with the built-in Pomodoro timer that logs your sessions.",
        hint: "LOAD DEMO DATA, CHECK OFF TODAY'S HABITS, THEN START A FOCUS SESSION.",
      },
      vault: {
        title: "Secure Notes Vault", icon: "\u{1F510}",
        url: "https://atharva2565-glitch.github.io/secure-notes-vault/",
        desc: "Private notes with real AES-256-GCM encryption in your browser — set a master password, and nothing readable is ever stored.",
        hint: "CREATE A VAULT PASSWORD, ADD A NOTE, LOCK IT, UNLOCK IT AGAIN.",
      },
      stadium: {
        title: "Atharva Arena — Seat Booking", icon: "\u{1F3DF}",
        url: "https://atharva2565-glitch.github.io/stadium-ticket-booking/",
        desc: "The future of ticketing, in 3D: orbit 12 Indian cricket stadiums, click a stand to fly into it, preview the view from your exact seat, and check out with QR tickets.",
        hint: "CLICK A STAND SECTION, PICK SEATS, THEN CHECK OUT.",
      },
      quiz: {
        title: "Quiz Rush", icon: "\u26A1",
        url: "https://atharva2565-glitch.github.io/quiz-rush/",
        desc: "A timed trivia rush — 6 categories, streak bonuses that snowball, 50-50 and +10-second lifelines, and a leaderboard chasing your name.",
        hint: "PICK A CATEGORY AND ANSWER BEFORE THE BAR EMPTIES. KEYS 1-4 WORK TOO.",
      },
      tools: {
        title: "Student Free Tools Hub", icon: "\u{1F9F0}",
        url: "https://atharva2565-glitch.github.io/student-free-tools/",
        desc: "Free forever, no signup — CGPA & attendance calculators, a QR generator, a secure password generator, an EMI calculator and a word counter. Try the CGPA tab first.",
        hint: "LOAD THE EXAMPLE SUBJECTS TO SEE YOUR SGPA INSTANTLY.",
      },
      runner: {
        title: "Code Runner", icon: "\u2328",
        url: "https://atharva2565-glitch.github.io/code-runner/",
        desc: "Write and run JavaScript, Python and web pages right in your browser — free for every student, nothing to install. Try running the default code.",
        hint: "PRESS RUN (OR CTRL+ENTER), THEN EDIT THE CODE AND RUN AGAIN.",
      },
      pdftools: {
        title: "PDF Tools", icon: "\u{1F4C4}",
        url: "https://atharva2565-glitch.github.io/pdf-tools/",
        desc: "Free PDF utilities that never upload your files — merge PDFs, turn images into a PDF, split/extract pages, and compress. Everything runs in your browser.",
        hint: "DROP TWO PDF FILES IN, REORDER, AND HIT MERGE.",
      },
      imagetools: {
        title: "Image Tools", icon: "\u{1F5BC}",
        url: "https://atharva2565-glitch.github.io/image-tools/",
        desc: "Compress, resize and convert images in bulk — entirely in your browser. Drag in photos, shrink them, and download as a ZIP. Nothing is uploaded.",
        hint: "LOAD SAMPLE IMAGES, PRESS PROCESS, THEN DOWNLOAD ALL (ZIP).",
      },
      notes: {
        title: "Study Notes Hub", icon: "\u{1F4D6}",
        url: "https://atharva2565-glitch.github.io/study-notes-hub/",
        desc: "Free BCA notes for C, Java, DBMS, OS, Networks and Python — searchable topics with code examples, favorites and reading progress. Try searching “factorial”.",
        hint: "SEARCH A KEYWORD, OPEN A TOPIC, MARK IT DONE.",
      },
      chat: {
        title: "Realtime Chat", icon: "\u{1F4AC}",
        url: "https://realtime-chat-app-td7i.onrender.com/",
        desc: "Full-stack realtime chat (React + Express + Socket.io + MongoDB): rooms, live typing indicators, online users, and persistent message history — deployed live on Render.",
        hint: "PICK A NAME, JOIN #GENERAL, SEND A MESSAGE — OPEN IT IN TWO TABS TO SEE LIVE TYPING.",
      },
      shortener: {
        title: "URL Shortener + Analytics", icon: "\u{1F517}",
        url: "https://url-shortener-z4sg.onrender.com/",
        desc: "Full-stack URL shortener (React + Express + MongoDB) with click analytics: custom aliases, QR codes, and per-link dashboards for clicks, devices and referrers — deployed live on Render.",
        hint: "SHORTEN ANY LINK (TRY A CUSTOM ALIAS), OPEN IT, THEN CHECK ITS ANALYTICS.",
      },
      vibe: {
        title: "VibeLab — Mood Music Synth", icon: "\u{1F3A7}",
        url: "https://atharva2565-glitch.github.io/vibe-lab/",
        desc: "A generative music synthesizer built with the WebAudio API: pick a mood (Calm, Focus, Happy, Sad, Energy), twist tempo, brightness and echo, and hear chords plus melody created live in your browser. Save your own vibes or copy a vibe link that encodes your exact settings.",
        hint: "PICK A MOOD, PRESS PLAY, THEN TWIST THE SLIDERS WHILE IT PLAYS.",
      },
      fruit: {
        title: "Fruit Ninja Clone", icon: "\u{1F349}",
        url: "https://atharva2565-glitch.github.io/fruit-ninja-clone/",
        desc: "A fan-made Fruit Ninja clone built from scratch: swipe (mouse or finger) to slice flying watermelons, oranges and golden apples, dodge bombs, chain 3+ fruit in one swipe for combo bonuses — with canvas physics, flying halves, juice particles and synthesized slice/bomb sounds.",
        hint: "DRAG ACROSS THE FRUIT TO SLICE IT — AVOID THE BOMBS, 3 LIVES ONLY.",
      },
      khazana: {
        title: "CodeKhazana — Copy. Paste. Ship.", icon: "\u{1F48E}",
        url: "https://atharva2565-glitch.github.io/codekhazana/",
        desc: "A treasure vault of tested, copy-paste code for developers: login & register pages, dashboards, navbars, forms, components and full Express/JWT/MongoDB backend starters — each with a live preview, one-click copy and ZIP download.",
        hint: "OPEN A LOGIN PAGE, CHECK THE LIVE PREVIEW, THEN COPY THE CODE.",
      },
      recall: {
        title: "RecallLab — Spaced Repetition", icon: "\u{1F9E0}",
        url: "https://atharva2565-glitch.github.io/recall-lab/",
        desc: "A spaced-repetition flashcard trainer with a real SM-2 scheduler: build decks, study only what's due, grade Again/Hard/Good/Easy and let the app bring each card back right before you'd forget it. Includes a DSA Patterns starter deck linked to real practice problems, streaks, stats, and JSON import/export — all private in your browser.",
        hint: "START A SESSION, FLIP A CARD, GRADE YOURSELF HONESTLY.",
      },
      tictactoe: {
        title: "Tic Tac Toe", icon: "\u274C",
        url: "https://atharva2565-glitch.github.io/Tic-Tac-Toe-Game/",
        desc: "Classic 2-player, vs AI at three difficulties (including unbeatable minimax), and the full-page Ultimate Tic Tac Toe mode.",
        hint: "PICK A MODE, THEN JUST CLICK A SQUARE. KEYBOARD PLAY WORKS TOO.",
      },
      lightbill: {
        title: "Light Bill Splitter", icon: "\u{1F4A1}",
        url: "https://atharva2565-glitch.github.io/light-bill-splitter/",
        desc: "A small real-world tool: split a household electricity bill fairly between roommates, with per-person usage and totals.",
        hint: "ENTER THE BILLS AND UNITS, THEN SEE EVERYONE'S SHARE.",
      },
    };

    const urlEl = document.getElementById("demoUrl");
    const openFull = document.getElementById("demoOpenFull");
    const iconEl = document.getElementById("demoIcon");
    const titleEl = document.getElementById("demoTitle");
    const descEl = document.getElementById("demoDesc");
    const hintEl = document.getElementById("demoHint");
    const loadBtn = document.getElementById("demoLoadBtn");

    let current = "snake";
    try {
      const saved = window.localStorage.getItem("portfolioDemoV1");
      if (saved && DEMOS[saved]) current = saved;
    } catch (e) {}

    let loadedOnce = false;
    let loadTimer = null;

    function selectDemo(key, loadNow) {
      const demo = DEMOS[key];
      if (!demo) return;
      current = key;
      tabs.forEach((tab) => {
        const on = tab.dataset.demo === key;
        tab.classList.toggle("active", on);
        tab.setAttribute("aria-selected", String(on));
      });
      if (urlEl) urlEl.textContent = demo.url.replace(/^https?:\/\//, "");
      if (openFull) openFull.href = demo.url;
      if (iconEl) iconEl.textContent = demo.icon;
      if (titleEl) titleEl.textContent = demo.title;
      if (descEl) descEl.textContent = demo.desc;
      if (hintEl) hintEl.textContent = demo.hint;
      iframe.setAttribute("title", demo.title + " live demo");
      try { window.localStorage.setItem("portfolioDemoV1", key); } catch (e) {}
      if (loadNow || loadedOnce) loadDemo();
      else {
        placeholder.hidden = false;
        iframe.hidden = true;
        loading.hidden = true;
      }
    }

    function loadDemo() {
      const demo = DEMOS[current];
      if (!demo) return;
      loadedOnce = true;
      placeholder.hidden = true;
      iframe.hidden = false;
      loading.hidden = false;
      if (loadingText) loadingText.textContent = "LOADING LIVE DEMO…";
      if (loadTimer) window.clearTimeout(loadTimer);
      loadTimer = window.setTimeout(() => {
        if (!loading.hidden && loadingText) {
          loadingText.textContent = "STILL LOADING? USE “OPEN FULL” ABOVE ↗";
        }
      }, 12000);
      const same = iframe.dataset.current === current && iframe.getAttribute("src") === demo.url;
      if (!same) {
        iframe.dataset.current = current;
        iframe.setAttribute("src", demo.url);
      } else {
        // Reload the same demo (e.g. pressing its tab again).
        iframe.setAttribute("src", "about:blank");
        window.requestAnimationFrame(() => iframe.setAttribute("src", demo.url));
      }
    }

    iframe.addEventListener("load", () => {
      if (loadTimer) window.clearTimeout(loadTimer);
      loading.hidden = true;
    });

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => selectDemo(tab.dataset.demo, true));
    });
    if (loadBtn) loadBtn.addEventListener("click", loadDemo);

    const fsBtn = document.getElementById("demoFullscreen");
    if (fsBtn) {
      fsBtn.addEventListener("click", () => {
        try {
          if (document.fullscreenElement) document.exitFullscreen();
          else if (frame.requestFullscreen) {
            const p = frame.requestFullscreen();
            if (p && p.catch) p.catch(() => {});
          }
        } catch (e) {}
      });
      document.addEventListener("fullscreenchange", () => {
        fsBtn.textContent = document.fullscreenElement ? "✕ EXIT FULLSCREEN" : "⛶ FULLSCREEN";
      });
    }

    selectDemo(current, false);
  })();

  /* ---------- contact form -> prefilled email ---------- */
  const contactForm = document.getElementById("contactForm");
  if (contactForm) {
    contactForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!contactForm.reportValidity()) return;
      const name = document.getElementById("cfName").value.trim();
      const email = document.getElementById("cfEmail").value.trim();
      const msg = document.getElementById("cfMsg").value.trim();
      const note = document.getElementById("formNote");
      if (note) note.textContent = "OPENING YOUR MAIL APP…";
      const subject = encodeURIComponent("Portfolio enquiry from " + name);
      const body = encodeURIComponent(msg + "\n\n— " + name + " (" + email + ")");
      window.location.href = "mailto:suryawanshiatharva623@gmail.com?subject=" + subject + "&body=" + body;
    });
  }
})();
