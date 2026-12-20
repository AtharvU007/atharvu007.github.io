// Project index: on wide screens the project name nearest the middle of the
// screen lights up and its panel shows on the right. Clicking a name does the same.
(function () {
  const wide = window.matchMedia("(min-width: 900px)");
  const projects = Array.from(document.querySelectorAll(".project"));
  if (!projects.length) return;

  function activate(target) {
    projects.forEach((p) => {
      const on = p === target;
      p.classList.toggle("is-active", on);
      const btn = p.querySelector(".project-btn");
      if (btn) btn.setAttribute("aria-current", on ? "true" : "false");
    });
  }

  projects.forEach((p) => {
    const btn = p.querySelector(".project-btn");
    if (btn) btn.addEventListener("click", () => { if (wide.matches) activate(p); });
  });

  // Light the name that crosses a band across the middle of the viewport.
  const observer = new IntersectionObserver(
    (entries) => {
      if (!wide.matches) return;
      entries.forEach((e) => {
        if (e.isIntersecting) activate(e.target.closest(".project"));
      });
    },
    { rootMargin: "-45% 0px -45% 0px" }
  );
  projects.forEach((p) => {
    const head = p.querySelector(".project-head");
    if (head) observer.observe(head);
  });

  activate(projects[0]);
})();
