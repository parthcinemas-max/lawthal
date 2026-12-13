// Browser app. Every view is a timed-cards screen: the front page, each section, the global edition,
// saved pieces and search results. Story pages open the same way, with the analysis below.
// Routes live in the hash (#gujarat, #<story-slug>, #about), so the site works as static files.
{
  const DATA = JSON.parse(document.getElementById("data").textContent);
  const { config: CFG, articles: ALL, pages: PAGES } = DATA;
  const MEDIA = "media";
  const SECTIONS = CFG.sections;
  const INTERVAL = 7000;        // ms each piece stays open before the next card opens
  const MAX_CARDS = 10;
  R.setSeal(CFG.seal); R.setPublisher(CFG.publisher?.publisherName); R.setTopics(CFG.topics);
  R.setGrievance({ wa: CFG.publisher?.grievanceWhatsApp, email: CFG.publisher?.grievanceOfficer?.email, site: (CFG.siteUrl || location.origin).replace(/\/$/, "") });
  const secOf = (a) => SECTIONS.find((s) => s.id === a.section);
  const href = (a) => `#${a.slug}`;
  const page = (id) => `#${id}`;
  const main = document.getElementById("main");
  const q = document.getElementById("q");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Only pieces whose slot has arrived are shown.
  const live = () => ALL.filter((a) => a.status === "published" && Date.parse(a.publishAt) <= Date.now())
    .sort((a, b) => Date.parse(b.publishAt) - Date.parse(a.publishAt));
  const firstParts = (list) => list.filter((a) => !a.series || a.series.part === 1);
  const rank = (list) => [...list].sort((a, b) => (b.significance || 0) - (a.significance || 0) || Date.parse(b.publishAt) - Date.parse(a.publishAt));

  // Everything a reader does (saved pieces, follows, pieces read, quiz answers) stays in this browser's
  // local storage. Nothing is sent anywhere; there are no accounts, cookies or analytics.
  const box = (key, empty) => ({ get() { try { return JSON.parse(localStorage.getItem(key)) ?? empty; } catch { return empty; } },
    set(v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage unavailable */ } } });
  const store = box("bb-saved", []), follows = box("bb-follow", []), reads = box("bb-read", []), quizzes = box("bb-quiz", {});
  document.documentElement.classList.add("js");
  const TOPICS = CFG.topics || [], DESKS = CFG.desks || [];
  const topicsOf = (a) => R.topicsOf(a, TOPICS);
  const deskOf = (id) => DESKS.find((d) => d.id === id);
  // Every section a reader can open or follow: courts and regions, topics, and the two audience desks.
  const ALLSECS = () => [...SECTIONS.map((s) => ({ id: s.id, label: s.label, group: "Courts & regions" })),
    { id: "global", label: "Global edition", group: "Courts & regions" },
    ...TOPICS.map((t) => ({ id: t.id, label: t.label, group: "Topics" })),
    ...DESKS.map((d) => ({ id: d.id, label: d.label, group: "Desks" }))];
  const inSec = (id) => (a) => a.section === id || (id === "global" && a.audience === "global") || topicsOf(a).includes(id)
    || (id === "boardroom") || (id === "exam-desk");

  // IST clock and edition: night (22:00-06:00 IST) is the global edition.
  const ist = () => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long",
      year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    return { date: `${p.weekday}, ${p.day} ${p.month} ${p.year}`, time: `${p.hour}:${p.minute}`, h: Number(p.hour) };
  };
  const isNight = () => { const h = ist().h; return h >= 22 || h < 6; };
  function tick() {
    const t = ist();
    const e = document.getElementById("edition");
    if (e) e.lastChild.textContent = `${isNight() ? "Night edition · Global" : "Day edition · India"} · ${t.date} · ${t.time} IST`;
  }

  // ---------- Timed cards controller ----------
  // The home page stacks one view per section; each runs on its own, and only while it is on screen.
  let running = [];
  function stopTimed() { running.forEach((t) => { clearTimeout(t.timer); t.off(); }); running = []; }

  function startTimed(root, list, { cover = false } = {}) {
    const cards = [...root.querySelectorAll(".tc-card")];
    if (!cards.length) return;
    const dets = [...root.querySelectorAll(".det")];
    const bar = root.querySelector(".tc-bar span"), num = root.querySelector(".tc-num span");
    const ind = root.querySelector(".tc-indicator"), status = root.querySelector("[data-status]");
    const playBtn = root.querySelector(".tc-play"), region = root.querySelector(".tc-details");
    const n = cards.length;
    let order = cards.map((_, i) => i), busy = false, paused = reduced, held = false, away = false;
    const S = { timer: 0 };
    root.style.setProperty("--interval", `${INTERVAL}ms`);

    // Geometry, recomputed on resize. Desktop follows the reference: cards in a row from ~42% across,
    // details on the left, pager under the cards. Phones: details above a row of smaller cards.
    let G;
    function measure() {
      const W = root.clientWidth, H = root.clientHeight, phone = W < 900;
      const cw = phone ? Math.min(128, W * 0.3) : Math.max(150, Math.min(220, W * 0.135));
      const ch = cw * 1.5, gap = phone ? 14 : Math.round(cw * 0.15);
      const left = phone ? 18 : Math.round(W * 0.42);
      let top = phone ? H - ch - 96 : Math.round(H * 0.42);
      if (!phone && top + ch > H - 120) top = H - 120 - ch;
      G = { W, H, cw, ch, gap, left, top, phone };
      root.style.setProperty("--rowL", `${left}px`);
      root.style.setProperty("--detW", `${left - Math.max(W * 0.04, 18) - 40}px`);
      root.style.setProperty("--detTop", `${Math.max(110, top - 40)}px`);
      if (phone) {   // Phones: no row of waiting cards. The story fills the screen; text sits above the controls.
        root.style.setProperty("--pagerTop", `${H - 84}px`);
        root.style.setProperty("--detBottom", "44px");
      } else {
        root.style.setProperty("--pagerTop", `${top + ch + 34}px`);
        root.style.setProperty("--detBottom", `${H - top + 26}px`);
      }
    }
    // On phones the waiting stories wait off screen to the right, full size, and slide in like a page.
    const slot = (k) => G.phone ? { left: G.W + 40 + k * 20, top: 0, width: G.W, height: G.H } : ({ left: G.left + k * (G.cw + G.gap), top: G.top, width: G.cw, height: G.ch });
    const FULL = () => ({ left: 0, top: 0, width: G.W, height: G.H });
    const put = (el, r) => { el.style.left = `${r.left}px`; el.style.top = `${r.top}px`; el.style.width = `${r.width}px`; el.style.height = `${r.height}px`; };

    function layout() {
      order.forEach((ci, k) => {
        const el = cards[ci];
        el.classList.toggle("full", k === 0);
        el.style.zIndex = k === 0 ? 2 : 30;
        put(el, k === 0 ? FULL() : slot(k - 1));
        el.tabIndex = k === 0 ? -1 : 0;
        el.setAttribute("aria-hidden", k === 0 ? "true" : "false");
      });
    }
    function chrome(animateText) {
      const a = order[0];
      bar.style.width = `${((a + 1) / n) * 100}%`;
      num.textContent = R.pad2(a + 1);
      dets.forEach((d, i) => {
        const on = i === a;
        if (on && animateText) { d.classList.remove("leave"); d.classList.add("enter"); void d.offsetWidth; d.classList.remove("enter"); }
        d.classList.toggle("on", on);
        if (!on && d.classList.contains("on") === false && animateText) d.classList.add("leave");
        d.inert = !on;
      });
      status.textContent = paused ? `Piece ${a + 1} of ${n}: ${list[a].title}` : "";
      syncSave();
      if (ind) { ind.classList.remove("run"); void ind.offsetWidth; if (!paused && !held) ind.classList.add("run"); }
    }
    function syncSave() {
      const b = root.querySelector(".det.on [data-save]");
      if (b) b.setAttribute("aria-pressed", store.get().includes(b.dataset.save));
    }

    // Move so that card `target` opens. The old piece stays behind while the new card fills the screen,
    // then slips round to the end of the row (next) or into the first slot (back), as in the reference.
    function go(target) {
      if (busy || target === order[0]) return;
      busy = true;
      if (!root.contains(document.activeElement)) { held = false; root.classList.toggle("paused", paused); }   // a hovered card may just have opened
      const old = order[0];
      const k = order.indexOf(target);
      const back = k === n - 1 && n > 2 && target !== order[1];
      if (back) order = [target, ...order.slice(0, n - 1)];
      else order = [...order.slice(k), ...order.slice(0, k)];
      const oldEl = cards[old], newEl = cards[target];
      newEl.style.zIndex = 3;
      newEl.classList.add("full");
      put(newEl, FULL());
      oldEl.style.zIndex = back ? 31 : 1;
      order.forEach((ci, j) => { if (j > 0 && ci !== old) { cards[ci].classList.remove("full"); cards[ci].style.zIndex = 30; put(cards[ci], slot(j - 1)); } });
      if (back) { oldEl.classList.remove("full"); put(oldEl, slot(order.indexOf(old) - 1)); }
      chrome(true);
      const dur = reduced ? 30 : 900;
      setTimeout(() => {
        if (!back) {   // the old piece reappears from the right into its place in the row
          oldEl.classList.add("still"); oldEl.classList.remove("full");
          put(oldEl, { ...slot(n - 1), left: G.W + 40 });
          void oldEl.offsetWidth; oldEl.classList.remove("still");
          oldEl.style.zIndex = 30;
          put(oldEl, slot(order.indexOf(old) - 1));
        }
        layout();
        busy = false;
        schedule();
      }, dur);
    }
    const step = (d) => go(order[d > 0 ? 1 : n - 1]);

    function schedule() {
      clearTimeout(S.timer);
      // Phones have no controls (no pause button), so the stories never move on by themselves there: the reader swipes.
      if (paused || held || away || n < 2 || G?.phone) { ind?.classList.remove("run"); return; }
      ind.classList.remove("run"); void ind.offsetWidth; ind.classList.add("run");
      S.timer = setTimeout(() => step(1), INTERVAL);
    }
    function setPaused(p) {
      paused = p;
      root.classList.toggle("paused", p);
      playBtn.setAttribute("aria-pressed", p);
      playBtn.setAttribute("aria-label", p ? "Play the slideshow" : "Pause the slideshow");
      region.setAttribute("aria-live", p ? "polite" : "off");
      schedule();
    }

    // Manual controls: arrows, pause/play, a waiting card opens on click, arrow keys, swipe.
    root.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => step(Number(b.dataset.go))));
    playBtn.addEventListener("click", () => setPaused(!paused));
    cards.forEach((el, i) => el.addEventListener("click", (e) => { if (i !== order[0]) { e.preventDefault(); go(i); } }));
    const onKey = (e) => {
      const r = root.getBoundingClientRect(), mid = innerHeight / 2;
      if (e.target.closest("input,textarea") || r.top > mid || r.bottom < mid) return;   // only the view on screen
      if (e.key === "ArrowRight") { e.preventDefault(); step(1); } else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
    };
    let sx = null;
    root.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; }, { passive: true });
    root.addEventListener("touchend", (e) => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); });
    // Pointing at a waiting card, the text or the controls holds the timer (not the whole screen, which the
    // pointer is always over); keyboard focus inside the view holds it too. Leaving lets it run again.
    const hold = (h) => { held = h; root.classList.toggle("paused", h || paused); schedule(); };
    [...cards, region, root.querySelector(".tc-pager")].forEach((el) => {
      el.addEventListener("mouseenter", () => { if (!el.classList.contains("full")) hold(true); });
      el.addEventListener("mouseleave", () => hold(false));
    });
    root.addEventListener("focusin", () => hold(true)); root.addEventListener("focusout", (e) => { if (!root.contains(e.relatedTarget)) hold(false); });
    root.querySelectorAll(".det [data-save]").forEach((b) => b.addEventListener("click", () => {
      const s = store.get(), k = b.dataset.save; store.set(s.includes(k) ? s.filter((x) => x !== k) : [...s, k]); syncSave();
    }));
    // Phones fire "resize" whenever the address bar slides in or out while scrolling; redrawing the cards then
    // makes the screen flicker. Only a real change (width, or a large height change such as rotation) re-lays out,
    // once per frame.
    let rz = 0;
    const onResize = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => {
      if (G && root.clientWidth === G.W && Math.abs(root.clientHeight - G.H) < 140) return;
      measure(); cards.forEach((c) => c.classList.add("still")); layout(); void root.offsetWidth; cards.forEach((c) => c.classList.remove("still")); }); };
    const onVis = () => { if (document.hidden) clearTimeout(S.timer); else schedule(); };
    addEventListener("keydown", onKey); addEventListener("resize", onResize); document.addEventListener("visibilitychange", onVis);
    // A view scrolled out of sight waits; it carries on when it comes back.
    const io = new IntersectionObserver(([e]) => { away = e.intersectionRatio < 0.5; schedule(); }, { threshold: [0, 0.5, 1] });
    io.observe(root);

    measure();
    cards.forEach((c) => c.classList.add("still"));
    // Opening: the row slides in from the right after a white cover sweeps away.
    order.forEach((ci, k) => { if (k) put(cards[ci], { ...slot(k - 1), left: slot(k - 1).left + (reduced ? 0 : 420) }); else put(cards[ci], FULL()); });
    void root.offsetWidth;
    cards.forEach((c) => c.classList.remove("still"));
    if (cover && !reduced) {
      const c = document.createElement("div"); c.className = "tc-cover"; document.body.append(c);
      requestAnimationFrame(() => requestAnimationFrame(() => c.classList.add("go")));
      setTimeout(() => c.remove(), 1400);
    }
    setTimeout(() => { layout(); chrome(true); setPaused(paused); }, cover && !reduced ? 500 : 60);

    running.push(Object.assign(S, { off() { io.disconnect(); removeEventListener("keydown", onKey); removeEventListener("resize", onResize); document.removeEventListener("visibilitychange", onVis); } }));
  }

  // ---------- Views ----------
  function frontList() {
    const L = firstParts(live());
    if (!L.length) return [];
    // Most significant of the last 24 hours first; at night the global edition leads.
    const recent = L.filter((a) => Date.parse(L[0].publishAt) - Date.parse(a.publishAt) < 864e5);
    const pool = rank(recent.length >= 4 ? recent : L);
    const lead = isNight() ? pool.filter((a) => a.audience === "global") : [];
    return [...new Set([...lead, ...pool, ...rank(L)])].slice(0, MAX_CARDS);
  }

  // Home page: the timed-cards hero (today's most significant pieces), then each section as a row of cards,
  // in menu order. The hero is the only full-screen view on the site.
  const SHELF = 5;   // cards per section on the home page; the section's own page shows them all
  const sectionList = (id) => rank(firstParts(live().filter((a) => a.section === id)));
  const topicList = (id) => rank(firstParts(live().filter((a) => topicsOf(a).includes(id))));
  const boardList = () => rank(firstParts(live())).sort((a, b) => (b.audience === "global") - (a.audience === "global"));
  const examList = () => rank(live()).sort((a, b) => (b.format === "Exam brief") - (a.format === "Exam brief"));
  function front() {
    const B = boardList();
    const shelves = [
      ...SECTIONS.map((s) => ({ id: s.id, label: s.label, kicker: "Court & region", list: sectionList(s.id) })),
      { id: "boardroom", label: deskOf("boardroom")?.label || "Boardroom Brief", kicker: "Desk · For corporates", list: B },
      ...TOPICS.map((t) => ({ id: t.id, label: t.label, kicker: "Topic", list: topicList(t.id) })),
      { id: "exam-desk", label: deskOf("exam-desk")?.label || "Exam Desk", kicker: "Desk · For aspirants and students", list: examList() },
    ].filter((v) => v.list.length);
    const list = frontList();
    main.innerHTML = R.renderTimed(list, { secOf, href, media: MEDIA, label: "Today's analysis", kicker: "Today's analysis",
      next: "Your briefing", empty: "The first analysis of the day will appear here shortly." })
      + wireBox()
      + hub(list)
      + `<div class="shelves">${shelves.map((v) => R.renderShelf(v.list.slice(0, SHELF), { secOf, href, media: MEDIA, label: v.label, kicker: v.kicker, all: `#${v.id}`, follow: v.id })).join("")}
        <p class="shelves-all"><a class="tc-pill dark" href="#sections">All ${ALLSECS().length} sections</a></p></div>`;
    fillWire();
    // Phones read the front page as a reel: the briefing and the reader tools come after the first five stories.
    if (matchMedia("(max-width:900px)").matches) {
      const tiles = main.querySelectorAll(".shelves .tile"), h = main.querySelector(".hub");
      const after = tiles[Math.min(4, tiles.length - 1)];
      if (after && h) after.after(h);
    }
    const root = main.querySelector(".tc[data-count]");
    if (root) startTimed(root, list, { cover: first });
    bindHub();
  }

  // "Your briefing": progress through today's pieces, and the ways in for each kind of reader.
  function hub(list) {
    const r = reads.get(), done = list.filter((a) => r.includes(a.slug)).length, n = list.length;
    const qz = quizzes.get(), total = live().reduce((k, a) => k + (a.quiz?.length || 0), 0);
    const answered = Object.values(qz).reduce((k, v) => k + Object.keys(v).length, 0);
    const right = Object.entries(qz).reduce((k, [slug, v]) => { const a = ALL.find((x) => x.slug === slug); return k + Object.entries(v).filter(([i, o]) => a?.quiz?.[i]?.answer === o).length; }, 0);
    const f = follows.get();
    const fresh = live().filter((a) => !r.includes(a.slug) && f.some((id) => inSec(id)(a))).length;
    const go = [
      ["#desk", "My Desk", f.length ? `${f.length} followed · ${fresh} unread` : "Follow the sections you track"],
      ["#boardroom", "Boardroom Brief", "What each ruling means for business, in a minute"],
      ["#exam-desk", "Exam Desk", `Quizzes: ${answered} of ${total} answered${answered ? ` · ${right} correct` : ""}`],
      ["#timeline", "Timeline", "Every development in date order"],
      ["#laws", "Law index", "Every Act and provision we have analysed"],
      ["#courts", "Courts & regulators", "Browse by forum"],
      ["#glossary", "Glossary", `${(CFG.glossary || []).length} terms explained`],
      ["#sections", "All sections", `${ALLSECS().length} courts, topics and desks`],
    ];
    return `<section class="hub" aria-labelledby="hub-h"><div class="hub-screen">
      <div class="hub-top"><div><p class="shelf-kicker">Your briefing</p><h2 id="hub-h">${done === n && n ? "You are up to date" : `${done} of ${n} of today's pieces read`}</h2></div>
        <div class="hub-meter" role="progressbar" aria-label="Today's pieces read" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${done}"><span style="width:${n ? (done / n) * 100 : 0}%"></span></div></div>
      <ol class="hub-list">${list.map((a, i) => `<li class="${r.includes(a.slug) ? "done" : ""}"><a href="${href(a)}"><span>${R.pad2(i + 1)}</span>${R.esc(a.shortTitle || a.title)}</a></li>`).join("")}</ol>
      </div><div class="hub-screen hub-tools">
      <p class="shelf-kicker"><span class="say-tap">Tap</span><span class="say-click">Click</span> a tool to open it</p><h2 class="hub-tools-h">Reader tools</h2>
      <nav class="hub-go" aria-label="Tools">${go.map(([h, t, d]) => `<a href="${h}"><b>${t}</b><small>${R.esc(d)}</small><span class="go-cta" aria-hidden="true">Open <i>→</i></span></a>`).join("")}</nav>
      <p class="hub-note">Your reading, follows and quiz answers are kept only in this browser. Nothing is sent to us.</p>
    </div></section>`;
  }
  function bindHub() { markRead(); bindFollow(); }
  // A listing page (a section, the global edition, saved pieces, search results): cards only.
  function cards(list, label, empty, extra = {}) {
    document.body.classList.add("solid");
    main.innerHTML = R.renderShelf(list, { secOf, href, media: MEDIA, label, level: 1, empty, ...extra }) + (extra.after || "");
    markRead(); bindFollow();
  }

  // Cards for pieces already read carry a tick; follow buttons reflect My Desk; the header badge counts
  // unread pieces in followed sections.
  function markRead() {
    const r = reads.get();
    document.querySelectorAll(".tile[data-slug]").forEach((t) => t.classList.toggle("is-read", r.includes(t.dataset.slug)));
    const f = follows.get(), n = live().filter((a) => !r.includes(a.slug) && f.some((id) => inSec(id)(a))).length;
    const b = document.getElementById("deskn"); if (b) { b.textContent = n || ""; b.hidden = !n; }
  }
  function bindFollow() {
    main.querySelectorAll("[data-follow]").forEach((b) => {
      const id = b.dataset.follow, sync = () => b.setAttribute("aria-pressed", follows.get().includes(id));
      b.addEventListener("click", (e) => { e.preventDefault(); const f = follows.get(); follows.set(f.includes(id) ? f.filter((x) => x !== id) : [...f, id]); sync(); markRead(); });
      sync();
    });
  }

  // GIFT City live wire: the latest official updates (IFSCA, GIFT City, GIFT SEZ), from /api/wire.json.
  const wireBox = () => `<section class="wire-box"><p class="shelf-kicker">Live wire · checked every 10 minutes</p><h2>Every official GIFT City update</h2><ol class="wire-list" id="wirelist"><li>Loading…</li></ol><p class="shelves-all"><a class="tc-pill dark" href="/wire.html">Open the full live wire</a></p></section>`;
  function fillWire() {
    const ol = document.getElementById("wirelist"); if (!ol) return;
    fetch("/api/wire.json?t=" + Date.now()).then((r) => r.json()).then((w) => {
      ol.innerHTML = (w.items || []).slice(0, 8).map((i) => `<li><span>${R.esc(i.date.split("-").reverse().join("/"))} · ${R.esc(i.source)} · ${R.esc(i.type)}</span><a href="${R.esc(i.url)}" target="_blank" rel="noopener">${R.esc(i.title)}</a></li>`).join("");
    }).catch(() => { ol.innerHTML = `<li><a href="/wire.html">Open the live wire</a></li>`; });
  }

  // ---------- More views ----------
  const group = (list, key) => list.reduce((m, a) => { for (const k of [].concat(key(a))) (m[k] ||= []).push(a); return m; }, {});
  const link = (a) => `<a href="${href(a)}">${R.esc(a.title)}</a>`;
  const explore = (cur) => `<nav class="subnav" aria-label="Explore">${[["timeline", "Timeline"], ["laws", "Law index"], ["courts", "Courts & regulators"], ["glossary", "Glossary"], ["sections", "All sections"]]
    .map(([id, t]) => `<a href="#${id}"${id === cur ? ` aria-current="page"` : ""}>${t}</a>`).join("")}</nav>`;
  const pageWrap = (kicker, title, about, body, cur) => { document.body.classList.add("solid");
    main.innerHTML = `<section class="tool-page">${cur ? explore(cur) : ""}<p class="shelf-kicker">${kicker}</p><h1>${title}</h1>${about ? `<p class="shelf-about">${about}</p>` : ""}${body}</section>`; };

  function sectionsView() {
    const L = live(), by = Object.groupBy(ALLSECS(), (x) => x.group);
    pageWrap("Explore", "All sections", "Courts and regions, subject desks for the people who use the law, and two desks for our readers. Follow any of them to build My Desk.",
      Object.entries(by).map(([g, xs]) => `<h2 class="grp">${g}</h2><div class="secgrid">${xs.map((x) => {
        const n = firstParts(L.filter(inSec(x.id))).length;
        return `<div class="sec-tile"><a href="#${x.id}"><b>${R.esc(x.label)}</b><small>${n} ${n === 1 ? "piece" : "pieces"}</small></a>${R.followBtn(x.id, x.label)}</div>`; }).join("")}</div>`).join(""), "sections");
    bindFollow();
  }
  function timelineView() {
    const L = [...live()].sort((a, b) => b.eventDate.localeCompare(a.eventDate) || (a.series?.part || 0) - (b.series?.part || 0));
    const by = group(L, (a) => a.eventDate.slice(0, 7));
    pageWrap("Explore", "Timeline", "Every development we have analysed, by the date of the judgment, order or notification.",
      `<div class="timeline">${Object.entries(by).map(([m, xs]) => `<h2 class="grp">${R.longDate(m + "-01").replace(/^1 /, "")}</h2><ol>${xs.map((a) =>
        `<li><time datetime="${a.eventDate}">${R.longDate(a.eventDate)}</time><span class="tl-kind">${R.esc(a.dateLabel)} · ${R.esc(secOf(a).label)}</span>${link(a)}</li>`).join("")}</ol>`).join("")}</div>`, "timeline");
  }
  function lawsView() {
    const L = live(), acts = {};
    for (const a of L) for (const st of a.statutes || []) ((acts[R.actOf(st)] ||= new Map()).set(a.slug, { a, st }));
    const names = Object.keys(acts).sort((x, y) => acts[y].size - acts[x].size || x.localeCompare(y));
    pageWrap("Explore", "Law index", "Every Act, set of rules and constitutional provision our analysis has dealt with, and the pieces that deal with it.",
      `<div class="laws">${names.map((n) => `<details${acts[n].size > 1 ? " open" : ""}><summary><b>${R.esc(n)}</b><small>${acts[n].size} ${acts[n].size === 1 ? "piece" : "pieces"}</small></summary><ul>${[...acts[n].values()].map(({ a, st }) =>
        `<li>${link(a)}<small>${R.esc(st)}</small></li>`).join("")}</ul></details>`).join("")}</div>`, "laws");
  }
  function courtsView() {
    const by = group(live(), (a) => String(a.court || "Other").split(/;\s*/));
    const names = Object.keys(by).sort((x, y) => by[y].length - by[x].length);
    pageWrap("Explore", "Courts & regulators", "Browse by the court, tribunal or authority that decided or issued it.",
      `<div class="secgrid wide">${names.map((n) => `<div class="forum"><h2>${R.esc(n)}</h2><ul>${by[n].map((a) => `<li>${link(a)}</li>`).join("")}</ul></div>`).join("")}</div>`, "courts");
  }
  function glossaryView() {
    const G = [...(CFG.glossary || [])].sort((x, y) => x.term.localeCompare(y.term, "en", { sensitivity: "base" }));
    pageWrap("Explore", "Glossary", "Plain-English meanings of the terms in our analysis. In every piece, the first use of a term is underlined: select it to see its meaning.",
      `<label class="gl-filter"><span class="sr">Filter terms</span><input type="search" placeholder="Filter terms" id="glf"></label><dl class="glossary">${G.map((g) => `<div data-t="${R.esc(g.term.toLowerCase())}"><dt>${R.esc(g.term)}</dt><dd>${R.esc(g.def)}</dd></div>`).join("")}</dl>`, "glossary");
    const f = document.getElementById("glf");
    f.addEventListener("input", () => { const t = f.value.trim().toLowerCase(); main.querySelectorAll(".glossary > div").forEach((d) => { d.hidden = t && !d.textContent.toLowerCase().includes(t); }); });
  }
  function boardroomView() {
    const d = deskOf("boardroom"), L = boardList();
    pageWrap("Desk · For corporates", R.esc(d.label), R.esc(d.about) + " Analysis, not legal advice.",
      R.followBtn("boardroom", d.label) + `<ol class="briefs">${L.map((a) => `<li class="brief">
        <a class="brief-pic" href="${href(a)}" tabindex="-1" aria-hidden="true">${a.image ? `<img src="${MEDIA}/${R.esc(a.image.id)}.jpg" alt="" loading="lazy" style="object-position:${R.esc(a.image.focus || "50% 50%")}">` : ""}</a>
        <div><p class="tl-kind">${R.esc(secOf(a).label)}${a.audience === "global" ? " · Global" : ""} · ${R.esc(a.dateLabel)} ${R.longDate(a.eventDate)}</p>
        <h2><a href="${href(a)}">${R.esc(a.title)}</a></h2>
        <p class="brief-what"><b>What it means:</b> ${R.esc(R.textOf(a.forCorporates))}</p>
        <ul>${a.takeaways.map((t) => `<li>${R.esc(R.textOf(t))}</li>`).join("")}</ul>
        <p class="brief-acts"><a href="${href(a)}">Full analysis</a><button type="button" data-copy="${R.esc(a.slug)}">Copy brief</button></p></div></li>`).join("")}</ol>
        <p class="toast" role="status" aria-live="polite"></p>`, "");
    bindFollow();
    main.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", () => copy(briefText(ALL.find((a) => a.slug === b.dataset.copy)), "Brief copied")));
  }
  function examView() {
    const d = deskOf("exam-desk"), L = examList(), qz = quizzes.get();
    pageWrap("Desk · For aspirants and students", R.esc(d.label), R.esc(d.about),
      R.followBtn("exam-desk", d.label) + `<ol class="briefs exam">${L.map((a) => {
        const n = a.quiz?.length || 0, got = Object.keys(qz[a.slug] || {}).length, ok = Object.entries(qz[a.slug] || {}).filter(([i, o]) => a.quiz?.[i]?.answer === o).length;
        return `<li class="brief"><div><p class="tl-kind">${R.esc(a.format || "Analysis")} · ${R.esc(secOf(a).label)} · ${R.longDate(a.eventDate)}</p>
        <h2><a href="${href(a)}">${R.esc(a.title)}</a></h2>
        <p class="brief-what"><b>Exam angle:</b> ${R.esc(R.textOf(a.forStudents))}</p>
        ${a.statutes?.length ? `<p class="prov">${a.statutes.map((x) => `<span>${R.esc(x)}</span>`).join("")}</p>` : ""}
        <p class="brief-acts">${n ? `<a href="#${R.esc(a.slug)}/exam">${got === n ? `Quiz done · ${ok} of ${n} correct · Try again` : got ? `Continue the quiz · ${got} of ${n}` : `Take the ${n}-question quiz`}</a>` : ""}<a href="${href(a)}">Read the analysis</a></p></div></li>`; }).join("")}</ol>`, "");
    bindFollow();
  }
  function deskView() {
    const f = follows.get(), r = reads.get();
    if (!f.length) {
      pageWrap("My Desk", "Build your desk", "Follow the courts, topics and desks you track. Your desk then gathers their pieces, unread first, and the bookmark badge in the header counts what is new. It is kept only in this browser.",
        `<div class="chips">${ALLSECS().map((x) => R.followBtn(x.id, x.label).replace('<span class="f-off">+ Follow</span>', `<span class="f-off">+ ${R.esc(x.label)}</span>`).replace('<span class="f-on">Following</span>', `<span class="f-on">✓ ${R.esc(x.label)}</span>`)).join("")}</div>
        <p><a class="tc-pill dark" href="#desk" id="deskgo">Show my desk</a></p>`, "");
      bindFollow();
      document.getElementById("deskgo").addEventListener("click", (e) => { e.preventDefault(); route(); });
      return;
    }
    const L = firstParts(live().filter((a) => f.some((id) => inSec(id)(a))));
    const list = [...L.filter((a) => !r.includes(a.slug)), ...L.filter((a) => r.includes(a.slug))];
    const labels = ALLSECS().filter((x) => f.includes(x.id));
    cards(list, "My Desk", "Nothing in the sections you follow yet.", { kicker: `Following ${labels.length}: ${labels.map((x) => x.label).join(", ")}`,
      after: (f.includes("gift-city") ? wireBox() : "") + `<div class="shelves"><p class="shelves-all"><a class="tc-pill dark" href="#sections">Change what you follow</a></p></div>` });
    fillWire();
  }

  // Reel on phones: the card on screen gets "on" (its headline slides in), a counter says which card of how many,
  // and after 5 seconds on a card a guide shows how to swipe (see below).
  let reelIO = null;
  const counter = document.createElement("div"); counter.className = "reel-count"; counter.setAttribute("aria-hidden", "true"); counter.hidden = true;
  document.body.append(counter);
  // After 5 seconds on a card, three small hints: "Previous" by an up arrow at the top, "Next" by a down arrow at the
  // bottom, "Tap to read" in the middle. A swipe hides them; a tap opens the story as usual.
  let tipTimer = 0;
  const TIP = `<span class="reel-tip" aria-hidden="true"><span class="rt rt-prev">↑ Previous</span><span class="rt rt-tap">Tap to read</span><span class="rt rt-next">↓ Next</span></span>`;
  const hideTip = () => { clearTimeout(tipTimer); main.querySelectorAll(".reel-tip").forEach((t) => t.remove()); };
  function reel(on) {
    reelIO?.disconnect(); reelIO = null; counter.hidden = true; hideTip();
    if (!on || !matchMedia("(max-width:900px)").matches) return;
    const tiles = [...main.querySelectorAll(".row .tile")];
    let cur = null;
    reelIO = new IntersectionObserver((es) => {
      for (const e of es) {
        e.target.classList.toggle("on", e.isIntersecting);
        if (e.isIntersecting && e.target !== cur) {
          cur = e.target; hideTip();
          const k = tiles.indexOf(cur); counter.textContent = `${R.pad2(k + 1)} / ${R.pad2(tiles.length)}`; counter.hidden = false;
          tipTimer = setTimeout(() => {
            if (!cur.classList.contains("on") || cur.querySelector(".reel-tip")) return;
            cur.insertAdjacentHTML("beforeend", TIP);
            const t = cur.querySelector(".reel-tip");
            if (k === 0) t.querySelector(".rt-prev").remove();
            if (k === tiles.length - 1) t.querySelector(".rt-next").remove();
            requestAnimationFrame(() => t.classList.add("show"));
          }, 5000);
        } else if (!e.isIntersecting && e.target === cur) { cur = null; hideTip(); }
      }
      if (!tiles.some((t) => t.classList.contains("on"))) counter.hidden = true;
    }, { threshold: 0.6 });
    tiles.forEach((t) => reelIO.observe(t));
  }
  // Any scroll of the reel (a swipe up or down) hides the guide.
  addEventListener("scroll", () => { if (main.querySelector(".reel-tip.show")) hideTip(); }, { passive: true });

  let first = true;
  function route() {
    const raw = decodeURIComponent(location.hash.slice(1));
    const [id, mode] = raw.split("/");
    const L = live();
    const story = L.find((a) => a.slug === id);
    const topic = TOPICS.find((t) => t.id === id);
    const sec = SECTIONS.find((s) => s.id === id);
    stopTimed();
    document.querySelectorAll(".nav a").forEach((a) => a.toggleAttribute("aria-current", a.getAttribute("href") === `#${id}` || (!id && a.getAttribute("href") === "#")));
    document.body.classList.toggle("solid", Boolean(PAGES[id]));
    let title = CFG.name;
    if (story) {
      const s = secOf(story);
      main.innerHTML = R.renderArticle(story, s, { href, media: MEDIA, secOf, page, basedOn: L.find((a) => a.slug === story.relatedSlug),
        seriesParts: story.series ? L.filter((a) => a.series?.id === story.series.id).sort((x, y) => x.series.part - y.series.part) : [],
        related: firstParts(L.filter((a) => a.section === story.section && a.slug !== story.slug && a.series?.id !== story.series?.id)).slice(0, 5) });
      title = `${story.title} · ${CFG.name}`;
      bindSave(); bindStory(story, mode);
      if (!reads.get().includes(story.slug)) reads.set([...reads.get(), story.slug]);
      markRead();
    } else if (sec) { cards(sectionList(sec.id), sec.label, "New analysis appears here as it is published.", { follow: sec.id, kicker: "Court & region", after: sec.id === "gift-city" ? wireBox() : "" }); fillWire(); title = `${sec.label} · ${CFG.name}`; }
    else if (topic) { cards(topicList(topic.id), topic.label, "New analysis on this topic appears here as it is published.", { follow: topic.id, kicker: "Topic" }); title = `${topic.label} · ${CFG.name}`; }
    else if (id === "boardroom") { boardroomView(); title = `Boardroom Brief · ${CFG.name}`; }
    else if (id === "exam-desk") { examView(); title = `Exam Desk · ${CFG.name}`; }
    else if (id === "desk") { deskView(); title = `My Desk · ${CFG.name}`; }
    else if (id === "sections") { sectionsView(); title = `All sections · ${CFG.name}`; }
    else if (id === "timeline") { timelineView(); title = `Timeline · ${CFG.name}`; }
    else if (id === "laws") { lawsView(); title = `Law index · ${CFG.name}`; }
    else if (id === "courts") { courtsView(); title = `Courts & regulators · ${CFG.name}`; }
    else if (id === "glossary") { glossaryView(); title = `Glossary · ${CFG.name}`; }
    else if (id === "global") { cards(rank(firstParts(L.filter((a) => a.audience === "global"))), "Global edition", "New analysis appears here as it is published.", { follow: "global", kicker: "For readers outside India" }); title = `Global edition · ${CFG.name}`; }
    else if (id === "saved") { const s = store.get(); cards(L.filter((a) => s.includes(a.slug)), "Saved pieces", "Pieces you save in this browser appear here."); title = `Saved · ${CFG.name}`; }
    else if (PAGES[id]) { main.innerHTML = `<article class="page"><h1>${R.esc(PAGES[id].title)}</h1>${PAGES[id].body}</article>`; title = `${PAGES[id].title} · ${CFG.name}`; }
    else if (id.startsWith("search-")) { search(q.value); return; }
    else front();
    // Lists of story cards scroll like a reel on phones: one full-screen story per swipe (see html.feed in the CSS).
    const isFeed = !story && Boolean(main.querySelector(".row .tile"));
    document.documentElement.classList.toggle("feed", isFeed);
    reel(isFeed); syncSaves();
    if (!first) { main.classList.remove("page-in"); void main.offsetWidth; main.classList.add("page-in"); }
    first = false;
    document.title = title;
    markRead();
    if (story && mode) document.getElementById("read")?.scrollIntoView(); else window.scrollTo(0, 0);
  }

  function search(term) {
    const t = term.trim().toLowerCase();
    if (!t) { route(); return; }
    const hits = live().filter((a) => [a.title, a.shortTitle, a.dek, a.court, a.bench, a.citation, a.format, ...(a.tags || []), ...(a.statutes || [])].join(" ").toLowerCase().includes(t));
    stopTimed();
    cards(hits, `Results for “${term.trim()}”`, "No analysis matches that search yet.");
  }

  // Save ribbons on cards: one handler for every card, and every ribbon for the same piece shows the same state.
  const syncSaves = () => { const s = store.get(); document.querySelectorAll(".tile [data-save]").forEach((b) => b.setAttribute("aria-pressed", s.includes(b.dataset.save))); };
  main.addEventListener("click", (e) => {
    const b = e.target.closest(".tile [data-save]"); if (!b) return;
    e.preventDefault(); const s = store.get(), k = b.dataset.save;
    store.set(s.includes(k) ? s.filter((x) => x !== k) : [...s, k]);
    syncSaves(); main.querySelectorAll(`.det [data-save="${CSS.escape(k)}"]`).forEach((d) => d.setAttribute("aria-pressed", store.get().includes(k)));
  });
  function bindSave() {
    main.querySelectorAll("[data-save]").forEach((b) => {
      if (b.closest(".tile")) return;
      const sync = () => b.setAttribute("aria-pressed", store.get().includes(b.dataset.save));
      b.addEventListener("click", () => { const s = store.get(), k = b.dataset.save; store.set(s.includes(k) ? s.filter((x) => x !== k) : [...s, k]); sync(); });
      sync();
    });
  }

  // ---------- Story tools ----------
  const briefText = (a) => [a.title, [a.court, a.citation].filter(Boolean).join(", "), `${a.dateLabel}: ${R.longDate(a.eventDate)}`, "",
    a.dek, "", "Key points:", ...a.takeaways.map((t) => `- ${R.textOf(t)}`), "", `What it means for business: ${R.textOf(a.forCorporates)}`, "",
    ...(a.sources?.length ? ["Sources:", ...a.sources.map((x, i) => `[${i + 1}] ${[x.publisher, x.byline].filter(Boolean).join(", ") || x.title}: ${x.url}`), ""] : []),
    `${location.href.split("#")[0]}#${a.slug}`, `${CFG.name}: analysis, not legal advice. Rely on the official text.`].join("\n");
  function copy(text, msg) {
    const t = main.querySelector(".toast");
    const done = (ok) => { if (t) { t.textContent = ok ? msg : "Copying is blocked here; select the text instead."; clearTimeout(t._h); t._h = setTimeout(() => { t.textContent = ""; }, 2600); } };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => done(true), () => done(fallback(text)));
    else done(fallback(text));
  }
  function fallback(text) { const ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch { ok = false; } ta.remove(); return ok; }

  // The evidence panel on phones: one clipping, sliding up from the bottom. Closes with the ×, a tap outside,
  // a swipe down on the panel, or Escape; focus returns to what opened it.
  const sheet = document.createElement("div");
  sheet.className = "sheet"; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-label", "Evidence");
  sheet.innerHTML = `<div class="sheet-panel"><div class="sheet-grip" aria-hidden="true"></div><div class="sheet-head"><p>Evidence</p><button type="button" class="sheet-close" aria-label="Close">×</button></div><div class="sheet-body"></div></div>`;
  document.body.append(sheet);
  let sheetFrom = null;
  const closeClip = () => { if (!sheet.classList.contains("open")) return; sheet.classList.remove("open"); document.body.style.overflow = ""; sheetFrom?.focus({ preventScroll: true }); };
  function openClip(ev, src, from) {
    const fig = ev?.querySelector(`.clip[data-src="${CSS.escape(String(src))}"]`); if (!fig) return;
    sheet.querySelector(".sheet-body").replaceChildren(fig.cloneNode(true));
    sheetFrom = from; sheet.classList.add("open"); document.body.style.overflow = "hidden";
    sheet.querySelector(".sheet-panel").scrollTop = 0; sheet.querySelector(".sheet-close").focus({ preventScroll: true });
  }
  sheet.addEventListener("click", (e) => { if (e.target === sheet || e.target.closest(".sheet-close")) closeClip(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") closeClip(); });
  addEventListener("hashchange", closeClip);
  { let y0 = null; const pnl = sheet.querySelector(".sheet-panel");
    pnl.addEventListener("touchstart", (e) => { y0 = pnl.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
    pnl.addEventListener("touchend", (e) => { if (y0 != null && e.changedTouches[0].clientY - y0 > 70) closeClip(); y0 = null; }); }

  function bindStory(a, mode) {
    const art = main.querySelector(".story");
    const setMode = (m) => { art.dataset.mode = m; art.querySelectorAll("[data-mode]").forEach((b) => { if (b.tagName === "BUTTON") b.setAttribute("aria-checked", b.dataset.mode === m); }); };
    art.querySelector('a[href="#read"]')?.addEventListener("click", (e) => { e.preventDefault(); document.getElementById("read").scrollIntoView({ behavior: reduced ? "auto" : "smooth" }); });
    art.querySelectorAll("button[data-mode]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
    if (["brief", "exam"].includes(mode)) setMode(mode);
    const url = `${location.href.split("#")[0]}#${a.slug}`, text = `${a.title} · ${CFG.name}`;
    const share = { linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
      x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
      whatsapp: `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`,
      email: `mailto:?subject=${encodeURIComponent(a.title)}&body=${encodeURIComponent(briefText(a))}` };
    art.querySelectorAll("[data-share]").forEach((l) => { l.href = share[l.dataset.share]; });
    art.querySelector('[data-act="brief"]').addEventListener("click", () => copy(briefText(a), "Brief copied: paste it into an email or chat"));
    art.querySelector('[data-act="cite"]').addEventListener("click", () => copy(`${a.citation || a.title}${a.court ? ` (${a.court}, ${R.longDate(a.eventDate)})` : ""}. Analysis: ${CFG.name}, ${url}`, "Citation copied"));
    art.querySelector('[data-act="print"]').addEventListener("click", () => print());
    // Reading progress along the top of the screen.
    const bar = art.querySelector(".readbar span"), body = art.querySelector(".story-grid");
    let pf = 0;
    const prog = () => { if (pf) return; pf = requestAnimationFrame(() => { pf = 0;
      if (!document.contains(body)) { removeEventListener("scroll", prog); return; } const r = body.getBoundingClientRect();
      bar.style.transform = `scaleX(${Math.min(100, Math.max(0, (innerHeight - r.top) / (r.height + innerHeight * 0.3) * 100)) / 100})`; }); };
    addEventListener("scroll", prog, { passive: true }); prog();
    glossarise(art.querySelector(".prose"), a);
    // Share: the phone's own share menu where there is one; otherwise the LinkedIn, X, WhatsApp and email links.
    art.querySelector('[data-act="share"]')?.addEventListener("click", async (e) => {
      if (navigator.share) { try { await navigator.share({ title: a.title, text, url }); } catch {} return; }
      e.currentTarget.closest(".acts").classList.toggle("open");
    });
    // Phones: a slim bar while reading (back, title, save, share), shown once the opening screen has scrolled away.
    const bar2 = document.createElement("div");
    bar2.className = "minibar"; bar2.setAttribute("role", "toolbar"); bar2.setAttribute("aria-label", "Story");
    bar2.innerHTML = `<button type="button" data-mb="back" aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2"/></svg></button>
      <span class="mb-title">${R.esc(a.title)}</span>
      <button type="button" data-save="${R.esc(a.slug)}" aria-pressed="false" aria-label="Save this piece"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4.5L6 21z" fill="currentColor"/></svg></button>
      <button type="button" data-mb="share" aria-label="Share"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v7h14v-7" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>`;
    art.prepend(bar2);
    bar2.querySelector('[data-mb="back"]').addEventListener("click", () => { if (history.length > 1) history.back(); else location.hash = ""; });
    bar2.querySelector('[data-mb="share"]').addEventListener("click", () => art.querySelector('[data-act="share"]').click());
    const mbSave = bar2.querySelector("[data-save]");
    const mbSync = () => { const on = store.get().includes(a.slug); mbSave.setAttribute("aria-pressed", on); art.querySelectorAll(`.det [data-save]`).forEach((b) => b.setAttribute("aria-pressed", on)); };
    mbSave.addEventListener("click", () => { const s = store.get(); store.set(s.includes(a.slug) ? s.filter((x) => x !== a.slug) : [...s, a.slug]); mbSync(); });
    art.querySelectorAll(".det [data-save]").forEach((b) => b.addEventListener("click", () => setTimeout(mbSync)));
    mbSync();
    const hero = art.querySelector(".tc-story");
    if (hero) new IntersectionObserver(([en]) => bar2.classList.toggle("show", !en.isIntersecting && en.boundingClientRect.top < 0)).observe(hero);
    // Evidence markers: a number opens the evidence under its paragraph and points to that source's lines.
    // On phones, a number or a source button opens that source's clipping in a panel instead.
    const phone = () => matchMedia("(max-width:900px)").matches;
    art.addEventListener("click", (e) => {
      const chip = e.target.closest(".ev-chip");
      if (chip) { openClip(chip.closest(".ev"), chip.dataset.src, chip); return; }
      const c = e.target.closest(".cite"); if (!c) return;
      e.preventDefault();
      let ev = c.closest("p, li")?.nextElementSibling;
      if (!ev?.matches?.(".ev")) ev = c.closest("section, .box")?.querySelector(".ev");
      if (ev && phone()) { openClip(ev, c.dataset.src, c); return; }
      if (!ev) { document.getElementById(`src-${Number(c.dataset.src) + 1}`)?.scrollIntoView({ block: "center" }); return; }
      ev.querySelectorAll(".clip").forEach((x) => x.classList.toggle("hit", x.dataset.src === String(c.dataset.src)));
      ev.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
    });
    // Quiz: one try per question; the score and answers are remembered in this browser.
    const qz = art.querySelector("[data-quiz]");
    if (qz) {
      const saved = () => quizzes.get()[a.slug] || {};
      const score = () => { const s = saved(), n = a.quiz.length, got = Object.keys(s).length, ok = Object.entries(s).filter(([i, o]) => a.quiz[i].answer === o).length;
        qz.querySelector(".qz-score").innerHTML = got === n ? `You scored ${ok} of ${n}. <button type="button" class="qz-reset">Try again</button>` : got ? `${got} of ${n} answered` : "";
        qz.querySelector(".qz-reset")?.addEventListener("click", () => { const all = quizzes.get(); delete all[a.slug]; quizzes.set(all); paint(); }); };
      const paint = () => { const s = saved();
        qz.querySelectorAll(".qz").forEach((li) => { const i = li.dataset.i, ans = Number(li.dataset.ans), pick = s[i];
          li.querySelectorAll("[data-o]").forEach((b) => { const o = Number(b.dataset.o); b.disabled = pick != null;
            b.classList.toggle("right", pick != null && o === ans); b.classList.toggle("wrong", pick === o && o !== ans);
            b.setAttribute("aria-pressed", pick === o); });
          li.querySelector(".qz-why").hidden = pick == null; });
        score(); };
      qz.querySelectorAll(".qz [data-o]").forEach((b) => b.addEventListener("click", () => {
        const i = b.closest(".qz").dataset.i, all = quizzes.get(); all[a.slug] = { ...(all[a.slug] || {}), [i]: Number(b.dataset.o) }; quizzes.set(all); paint(); }));
      paint();
    }
  }

  // Glossary: the first use of each term in a piece's text becomes a button that shows its meaning.
  function glossarise(root, a) {
    if (!root) return;
    const statutes = (a.statutes || []).join(" ");
    const terms = (CFG.glossary || []).filter((g) => !g.when || statutes.includes(g.when)).sort((x, y) => y.term.length - x.term.length);
    const used = new Set();
    for (const g of terms) {
      const re = new RegExp(`(^|[^A-Za-z0-9])(${g.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?![A-Za-z0-9(])`, /^[A-Z]/.test(g.term) && g.term.length < 6 ? "" : "i");
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => n.parentElement.closest("button,.term,h2,.cites,.ev") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
      let n;
      while ((n = walker.nextNode()) && !used.has(g.term)) {
        const m = re.exec(n.nodeValue); if (!m) continue;
        const start = m.index + m[1].length, mid = n.splitText(start); mid.splitText(m[2].length);
        const b = document.createElement("button"); b.type = "button"; b.className = "term"; b.textContent = mid.nodeValue;
        b.setAttribute("aria-expanded", "false"); b.dataset.def = g.def;
        mid.replaceWith(b); used.add(g.term);
      }
    }
    root.addEventListener("click", (e) => {
      const b = e.target.closest(".term"); if (!b) return;
      const open = b.getAttribute("aria-expanded") === "true";
      root.querySelectorAll(".term-pop").forEach((p) => p.remove()); root.querySelectorAll(".term").forEach((t) => t.setAttribute("aria-expanded", "false"));
      if (open) return;
      const p = document.createElement("span"); p.className = "term-pop"; p.setAttribute("role", "note"); p.textContent = b.dataset.def;
      b.after(p); b.setAttribute("aria-expanded", "true");
    });
  }

  let timer;
  q.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => search(q.value), 250); });
  document.getElementById("qform").addEventListener("submit", (e) => { e.preventDefault(); search(q.value); });
  document.getElementById("qbtn").addEventListener("click", () => { const f = document.getElementById("qform"); f.classList.toggle("open"); if (f.classList.contains("open")) q.focus(); });
  // Phones: the sections live behind a menu button and open as a full-screen list.
  const mbtn = document.getElementById("mbtn");
  const menu = (on) => { document.body.classList.toggle("menu-open", on); mbtn?.setAttribute("aria-expanded", on); mbtn?.setAttribute("aria-label", on ? "Close sections menu" : "Sections menu");
    mbtn?.querySelector("path")?.setAttribute("d", on ? "M5 5l14 14M19 5L5 19" : "M4 7h16M4 12h16M4 17h16"); };
  mbtn?.addEventListener("click", () => menu(!document.body.classList.contains("menu-open")));
  document.getElementById("mainnav")?.addEventListener("click", (e) => { if (e.target.closest("a")) menu(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("menu-open")) { menu(false); mbtn.focus(); } });
  addEventListener("hashchange", () => menu(false));
  addEventListener("hashchange", route);
  tick(); setInterval(tick, 30000);
  route();
}
