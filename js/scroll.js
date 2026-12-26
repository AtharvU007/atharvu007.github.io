// Home page scroll effects: the name docks in the header, a trace feeds each project, titles gain
// weight near the middle of the screen, and Hamerschlag Hall lights up at the end.
// Scrolling itself is never slowed, snapped or held. Anything that has to track the page exactly
// (the trace's tip, the hall rising) is done in CSS, so it can't lag behind the scroll.
(function () {
  const root = document.documentElement;
  const $ = (s) => document.querySelector(s), $$ = (s) => Array.from(document.querySelectorAll(s));
  const clamp = (v) => Math.max(0, Math.min(1, v)), smooth = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), wide = matchMedia("(min-width: 900px)");
  const NS = "http://www.w3.org/2000/svg";

  /* ---------- Name to header ---------- */
  const nav = $(".nav"), h1 = $(".hero h1"), brand = $(".brand a").firstChild;
  const fly = document.createElement("div");
  fly.className = "dock-name"; fly.setAttribute("aria-hidden", "true");
  fly.innerHTML = '<span>Atharv</span><span>Uddi<i class="typed"></i><i class="caret"><b>_</b></i></span>';
  document.body.append(fly);
  const words = Array.from(fly.children, (el) => ({ el }));
  let dockAt = 1;

  function box(node, a, b) {
    const r = document.createRange(); r.setStart(node, a); r.setEnd(node, b);
    return r.getBoundingClientRect();
  }
  // Touch screens scroll the page without waiting for scripts, so a name moved by script stutters.
  // There, the same path is written out as a CSS animation tied to the scroll position, which the
  // browser plays in step with the page. The name then lives in the header, so the two can't drift.
  const path = document.createElement("style"); document.head.append(path);
  const canTie = CSS.supports("animation-timeline: scroll()");
  let tied = false;
  function untie() {
    tied = false; root.classList.remove("name-tied"); path.textContent = "";
    if (fly.parentNode !== document.body) document.body.append(fly);
  }
  function tie() {
    const at = nav.getBoundingClientRect(), stick = -parseFloat(getComputedStyle(nav).top) || 0;
    nav.append(fly); root.classList.add("name-tied"); // from here the words are placed from the header's corner
    words.forEach((w) => { w.own = { x: 0, y: 0, h: 0 }; const r = box(w.el.firstChild, 0, w.el.firstChild.length); w.own = { x: r.left - at.left, y: r.top - at.top, h: r.height }; });
    const steps = [stick / dockAt]; for (let i = 0; i <= 40; i++) steps.push(i / 40);
    steps.sort((a, b) => a - b);
    const frames = [[], []];
    steps.forEach((t) => {
      const slid = Math.min(t * dockAt, stick); // the header itself moves up this much before it sticks
      place(t).forEach(([x, y, k], i) => frames[i].push(`${(t * 100).toFixed(3)}%{transform:translate(${x.toFixed(2)}px,${(y + slid).toFixed(2)}px) scale(${k.toFixed(5)})}`));
    });
    // At the end the flying name gives way to the header's own, sharper copy in the same spot
    path.textContent = `@keyframes name-a{${frames[0].join("")}}@keyframes name-b{${frames[1].join("")}}
      .name-tied{--dock:${dockAt.toFixed(2)}px}`;
    tied = true;
  }
  function measureName() {
    untie();
    const size = getComputedStyle(h1).fontSize, big = [h1.childNodes[0], h1.childNodes[2]];
    const stuck = parseFloat(getComputedStyle(nav).top) - nav.getBoundingClientRect().top; // to where the header sticks
    words.forEach((w, i) => {
      w.el.style.fontSize = size; w.el.style.transform = "none";
      const own = box(w.el.firstChild, 0, w.el.firstChild.length), from = box(big[i], 0, big[i].length), to = box(brand, i * 7, 6 + i * 5);
      w.own = { x: own.left, y: own.top, h: own.height };
      w.from = { x: from.left, y: from.top + scrollY, h: from.height };
      w.to = { x: to.left, y: to.top + stuck, h: to.height };
    });
    dockAt = Math.max(80, words[1].from.y + words[1].from.h - nav.offsetHeight - 10);
    const line = h1.getBoundingClientRect(), last = box(big[1], 0, big[1].length);
    room.style.left = last.right - line.left + "px"; room.style.top = last.top - line.top + "px"; room.style.height = last.height + "px";
    if (typed && !desk.matches) write("");
    while (typed && !fits()) write([...typed].slice(0, -1).join("")); // a narrower window
    if (canTie && !desk.matches && !calm.matches) tie();
  }
  // Where the two words are, and how large, a fraction t of the way to the header.
  // They travel as one group. The second slides from under the first to beside it,
  // clearing it sideways before it rises.
  function place(t) {
    const e = smooth(t), [A, B] = words;
    const size = mix(A.from.h, A.to.h, e), ax = mix(A.from.x, A.to.x, e), ay = mix(A.from.y, A.to.y, e);
    const across = smooth(clamp(t / 0.55)), up = smooth(clamp((t - 0.38) / 0.62));
    const dx = mix((B.from.x - A.from.x) / A.from.h, (B.to.x - A.to.x) / A.to.h, across), dy = mix((B.from.y - A.from.y) / A.from.h, (B.to.y - A.to.y) / A.to.h, up);
    return [[A, ax, ay], [B, ax + dx * size, ay + dy * size]].map(([w, x, top]) => {
      const k = size / w.own.h;
      return [x - w.own.x * k, top - w.own.y * k, k];
    });
  }
  function moveName(y) {
    if (tied) { root.classList.remove("name-moving", "name-docked"); return; }
    const t = calm.matches ? +(y >= dockAt) : clamp(y / dockAt);
    root.classList.toggle("name-moving", t > 0 && t < 1);
    root.classList.toggle("name-docked", t >= 1);
    if (typed && y > SLACK) erase();
    flown = t;
    caret.style.opacity = typed ? 1 : 1 - clamp((t - 0.04) / 0.22);
    if (t <= 0 || t >= 1) return;
    place(t).forEach(([x, top, k], i) => { words[i].el.style.transform = `translate(${x}px, ${top}px) scale(${k})`; });
  }

  /* ---------- Type at the cursor ---------- */
  // While the cursor is blinking beside the name, anything you type appears there. Scroll away and
  // it backspaces itself. Nothing is stored or sent. Desktop only: it needs a real keyboard and room.
  const desk = matchMedia("(min-width: 900px) and (hover: hover) and (pointer: fine)");
  const MOST = 16, SLACK = 12; // characters; pixels of scroll that don't count as leaving
  const caret = fly.querySelector(".caret"), blink = $(".hero .cursor");
  const spot = document.createElement("span"); spot.className = "typed"; spot.setAttribute("aria-hidden", "true"); blink.before(spot);
  const spots = [spot, fly.querySelector(".typed")];
  // The empty end of the line shows a text pointer, the only hint there is
  const room = document.createElement("span"); room.className = "type-here"; h1.append(room);
  let typed = "", flown = 0, erasing = null, still = 0, leaving = 0;

  // Two phrases go somewhere. Capitals and spaces don't matter.
  const DOORS = {
    easteregg: "https://en.wikipedia.org/wiki/Easter_egg_(media)",
    rickroll: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  };
  const plain = (text) => text.toLowerCase().replace(/\s+/g, "");

  function write(text) {
    typed = text; spots.forEach((el) => { el.textContent = text; el.style.fontSize = ""; });
    clearTimeout(leaving); // any change, or scrolling away, calls it off
  }
  // The cursor itself still has to fit on the line
  const fits = () => blink.getBoundingClientRect().right <= h1.getBoundingClientRect().left + h1.clientWidth + 0.5 && blink.offsetTop <= spot.offsetTop + 2 && root.scrollWidth <= innerWidth;
  function attempt(text) {
    const was = typed, wide = h1.clientWidth, over = () => !fits() || h1.clientWidth > wide; // past the edge, or pushing it out
    if ([...text].length > MOST) text = [...text].slice(0, MOST).join("");
    write(text);
    // In a small window the phrases above shrink to fit; anything else stops at the edge
    if (Object.keys(DOORS).some((door) => door.startsWith(plain(text))))
      for (let k = 0.95; k >= 0.35 && over(); k -= 0.05) spots.forEach((el) => { el.style.fontSize = k + "em"; });
    while (typed.length > was.length && over()) write([...typed].slice(0, -1).join(""));
    const full = typed === was;
    blink.classList.remove("full"); void blink.offsetWidth; // restart the nudge
    if (full) blink.classList.add("full");
    const door = !full && DOORS[plain(typed)];
    if (door) leaving = setTimeout(() => { location.href = door; }, 250); // a beat to see it land
    blink.classList.add("steady"); clearTimeout(still); still = setTimeout(() => blink.classList.remove("steady"), 450); // solid while typing
  }
  function erase() {
    if (erasing || !typed) return;
    if (calm.matches) { write(""); return; }
    const from = [...typed];
    erasing = { from, t: 0, time: Math.min(0.6, 0.2 + from.length * 0.03) };
    wake();
  }
  function stepErase(dt) {
    if (!erasing) return;
    erasing.t += dt;
    const n = erasing.from.length, held = Math.pow(clamp(erasing.t / erasing.time), 1.35); // slow first, then like a held key
    // However fast the page is flicked, it is gone before the name reaches the header
    const left = Math.min(Math.ceil(n * (1 - held)), Math.ceil(n * (1 - clamp((flown - 0.15) / 0.4))));
    if (left < [...typed].length) write(erasing.from.slice(0, left).join(""));
    if (!typed) erasing = null;
  }
  addEventListener("keydown", (e) => {
    if (!desk.matches || scrollY > SLACK || erasing || e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || (e.altKey && !e.getModifierState("AltGraph"))) return;
    const at = document.activeElement;
    if (at && at.matches("input, textarea, select, [contenteditable]")) return;
    if (e.key === "Backspace" && typed) { e.preventDefault(); attempt([...typed].slice(0, -1).join("")); blink.classList.remove("full"); }
    else if (e.key === "Escape" && typed) erase();
    else if ([...e.key].length === 1) {
      // Space keeps its usual job (scroll, or press a focused button) until there is something typed
      if (e.key === " " && (!typed || (at && at.matches("a, button, summary")))) return;
      e.preventDefault(); attempt(typed + e.key);
    }
  });
  addEventListener("pageshow", (e) => { if (e.persisted) write(""); }); // a clean line on the way back

  /* ---------- Trace ---------- */
  // The tip is a sticky element that the browser holds at a fixed height on screen while the page
  // slides under it; the lit line hangs from it. Script only draws the branches.
  const trace = document.createElement("div");
  trace.className = "trace"; trace.setAttribute("aria-hidden", "true");
  trace.innerHTML = '<div class="trace-tip"></div><div class="trace-fill"></div>';
  document.body.append(trace);
  const tip = trace.firstChild;
  const svg = (cls, inner) => {
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("class", cls); s.setAttribute("aria-hidden", "true"); s.innerHTML = inner;
    return s;
  };
  const branches = $$(".scene").map((scene) => {
    const d = "M0 0 14 14H61";
    const el = svg("branch", `<path d="${d}"/><path class="live" d="${d}" pathLength="1"/><circle cx="66" cy="14" r="4"/>`);
    scene.prepend(el);
    return { el, live: el.children[1], long: 67, at: -1 };
  });

  /* ---------- Hall ---------- */
  const foot = $(".contact"), ground = $(".contact-foot");
  const beacon = document.createElement("div");
  beacon.className = "beacon"; beacon.setAttribute("aria-hidden", "true");
  const hall = $(".hall svg").cloneNode(true);
  hall.querySelector("defs").remove(); // the gradients come from the one in the header
  beacon.append(hall); foot.insertBefore(beacon, ground);

  // Last stretch, from where the tip comes to rest to the foot of the hall. It runs on its own
  // clock once the page ends, so it is one even movement however you scrolled there. Scrolling back
  // up, the whole line stays lit until this stretch is off screen, so it can never come apart.
  const tail = svg("tail", '<path/><path class="live"/><circle r="4"/>');
  foot.append(tail);
  const [tailBase, tailLive, tailTip] = tail.children;
  const LEAD = 40; // it takes over this far above the point where the tip would stop
  let length = 0, run = 0, goal = 0, lamp = 0;
  function measureTail() {
    const f = foot.getBoundingClientRect(), g = Math.round(ground.getBoundingClientRect().top - f.top) + 1;
    const start = Math.round(trace.getBoundingClientRect().bottom - f.top), end = Math.round(hall.getBoundingClientRect().left - f.left);
    const d = `M22 ${start - LEAD}V${g - 26}L48 ${g}H${end}`;
    tailBase.setAttribute("d", d); tailLive.setAttribute("d", d);
    length = tailLive.getTotalLength(); tailLive.style.strokeDasharray = `${length} ${length + 10}`;
    showTail();
  }
  function showTail() {
    const p = run < 0.5 ? 2 * run * run : 1 - Math.pow(-2 * run + 2, 2) / 2;
    if (length) {
      tailLive.style.strokeDashoffset = length * (1 - p);
      const at = tailLive.getPointAtLength(length * p);
      tailTip.setAttribute("transform", `translate(${at.x.toFixed(2)} ${at.y.toFixed(2)})`);
    }
    root.classList.toggle("tail-on", run > 0);
  }
  // The lamps follow the current up, and settle back slowly
  const lampGoal = () => (wide.matches ? smooth(clamp((run - 0.62) / 0.38)) : smooth(run));

  /* ---------- Each scroll ---------- */
  const names = $$(".project .name"), native = CSS.supports("animation-timeline: view()");
  function update() {
    const y = Math.max(0, scrollY), vh = innerHeight, left = root.scrollHeight - vh - y;
    moveName(y);
    if (wide.matches) {
      const line = tip.getBoundingClientRect().top;
      // Past the fork, a branch grows as far as the tip has moved on, and shrinks back the same way,
      // starting 30px late: on a fast flick back up, it is gone before the tip gets there
      branches.forEach((b) => {
        const p = calm.matches ? 1 : clamp((line - 30 - b.el.getBoundingClientRect().top) / b.long);
        if (p === b.at) return;
        b.at = p; b.live.style.strokeDashoffset = 1.01 * (1 - p); b.el.classList.toggle("fed", p === 1);
      });
      names.forEach((n) => {
        const r = n.getBoundingClientRect(); if (r.bottom < -200 || r.top > vh + 200) return;
        const near = calm.matches ? 1 : smooth(clamp(1.25 - Math.abs(r.top + r.height / 2 - vh * 0.36) / (vh * 0.42)));
        const w = 400 + Math.round(near * 60) * 5; // steps of 5 are too fine to see
        if (n._w !== w) { n._w = w; n.style.setProperty("--w", w); n.style.setProperty("--near", Math.round(near * 100) + "%"); }
      });
      const rest = trace.getBoundingClientRect().bottom;
      if (rest - line <= LEAD && !goal) {
        goal = 1;
        if (!run && length) run = Math.sqrt((LEAD - Math.max(0, rest - line)) / length / 2); // from where the tip is now
      } else if (rest > vh + LEAD + 12) goal = 0;
    } else goal = left < 120 ? 1 : left > 260 ? 0 : goal;
    if (!native) beacon.style.setProperty("--rise", calm.matches ? 1 : clamp(1 - left / (foot.offsetHeight * 0.95)));
    if (calm.matches && !lamp) { goal = run = lamp = 1; showTail(); beacon.style.setProperty("--lit", 1); }
  }
  let frame = 0, then = 0;
  function tick(now) {
    const dt = Math.min(0.05, (now - then) / 1000 || 0.016); then = now;
    update(); stepErase(dt);
    if (run !== goal && !calm.matches) { run = goal ? Math.min(1, run + dt / 1.5) : wide.matches ? 0 : Math.max(0, run - dt / 0.8); showTail(); }
    const want = lampGoal();
    if (lamp !== want && !calm.matches) {
      lamp = want > lamp ? want : Math.max(want, lamp - dt / 0.8);
      beacon.style.setProperty("--lit", lamp.toFixed(3));
    }
    frame = erasing || ((run !== goal || lamp !== want) && !calm.matches) ? requestAnimationFrame(tick) : 0;
  }
  const wake = () => { if (!frame) { then = performance.now(); frame = requestAnimationFrame(tick); } };
  const measure = () => { measureName(); measureTail(); wake(); };
  addEventListener("scroll", wake, { passive: true });
  // Only a change of width or font moves anything measured here
  let width = 0;
  new ResizeObserver(() => { const w = root.clientWidth; if (w !== width) { width = w; names.forEach((n) => { n._w = 0; }); measure(); } }).observe(root);
  document.fonts.ready.then(measure);
  document.fonts.addEventListener("loadingdone", measure);
})();
