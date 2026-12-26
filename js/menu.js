// Projects menu in the header. A trace leaves the button, runs down the panel and branches to each
// project. Point at one and the current stops there; otherwise it rests on the page you are on, or
// feeds them all. This script draws the trace and sets the state; css/style.css does the moving.
(function () {
  const NS = "http://www.w3.org/2000/svg", X = 24, FORK = 14; // trunk position; height of each 45 degree branch

  document.addEventListener("DOMContentLoaded", () => {
    const menu = document.querySelector(".menu"), button = menu.querySelector("button"), panel = menu.querySelector(".menu-panel");
    const links = Array.from(panel.querySelectorAll("a")), here = links.findIndex((a) => a.hasAttribute("aria-current"));

    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "menu-trace"); svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = '<path/><path class="live trunk"/>' + links.map(() => '<g><path/><path class="live" pathLength="1"/><circle r="4"/></g>').join("");
    panel.prepend(svg);
    const [base, trunk, ...branches] = svg.children;
    let forks = [], length = 0, target = -1;

    // offset* and the panel's own box ignore the opening animation, so this is right at any moment
    function draw() {
      const from = button.querySelector("svg").getBoundingClientRect();
      const x = Math.round(from.left + from.width / 2 - panel.getBoundingClientRect().left) - 1;
      const ys = links.map((a) => a.offsetTop + a.offsetHeight / 2), last = ys[ys.length - 1] - FORK;
      const d = `M${x} 0V8L${x - 8} 16H${X + 10}L${X} 26V${last}`;
      base.setAttribute("d", d); trunk.setAttribute("d", d);
      length = trunk.getTotalLength(); trunk.style.strokeDasharray = `${length} ${length + 10}`;
      forks = ys.map((y) => length - (last - y + FORK));
      branches.forEach((g, i) => {
        const b = `M${X} ${ys[i] - FORK}l${FORK} ${FORK}h9`;
        g.children[0].setAttribute("d", b); g.children[1].setAttribute("d", b);
        g.children[2].setAttribute("cx", X + FORK + 13); g.children[2].setAttribute("cy", ys[i]);
        g.style.setProperty("--reach", (forks[i] / length).toFixed(3)); // when the current gets here on the way down
      });
      feed();
    }
    function feed() {
      const open = menu.classList.contains("is-open"), at = target < 0 ? here : target;
      trunk.style.strokeDashoffset = !open ? length : at < 0 ? 0 : length - forks[at];
      branches.forEach((g, i) => g.classList.toggle("fed", open && (at < 0 || at === i)));
      links.forEach((a, i) => { a.classList.toggle("is-on", at === i); a.classList.toggle("is-off", at >= 0 && at !== i); });
    }
    function aim(i) {
      if (i === target) return;
      target = i; menu.classList.add("is-settled"); // from here on, moves are quick and have no entrance delay
      feed();
    }
    function set(open) {
      if (open === menu.classList.contains("is-open")) return;
      target = -1;
      if (open) { menu.classList.remove("is-settled"); draw(); void panel.offsetWidth; }
      menu.classList.toggle("is-open", open);
      document.documentElement.classList.toggle("menu-open", open);
      button.setAttribute("aria-expanded", String(open));
      feed();
    }

    button.addEventListener("click", () => set(!menu.classList.contains("is-open")));
    links.forEach((a, i) => {
      a.addEventListener("pointerenter", (e) => { if (e.pointerType !== "touch") aim(i); });
      a.addEventListener("focus", () => { if (a.matches(":focus-visible")) aim(i); });
    });
    panel.addEventListener("pointerleave", () => aim(links.indexOf(document.activeElement)));
    menu.addEventListener("focusout", (e) => { if (e.relatedTarget && !menu.contains(e.relatedTarget)) set(false); });
    document.addEventListener("pointerdown", (e) => { if (!menu.contains(e.target)) set(false); });
    menu.addEventListener("keydown", (e) => {
      const open = menu.classList.contains("is-open"), i = links.indexOf(document.activeElement), n = links.length;
      if (e.key === "Escape" && open) { set(false); button.focus(); }
      else if (e.key === "ArrowDown") { set(true); links[(i + 1) % n].focus(); }
      else if (e.key === "ArrowUp" && open) links[i < 0 ? n - 1 : (i + n - 1) % n].focus();
      else return;
      e.preventDefault();
    });
    addEventListener("resize", () => { if (menu.classList.contains("is-open")) draw(); });
    addEventListener("pageshow", (e) => { if (e.persisted) set(false); }); // closed on the way back
  });
})();
