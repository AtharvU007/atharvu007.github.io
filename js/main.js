// Project list: the project nearest the middle of the screen gets the lit marker.
(function () {
  const projects = Array.from(document.querySelectorAll(".project"));
  if (!projects.length || !("IntersectionObserver" in window)) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) projects.forEach((p) => p.classList.toggle("is-active", p === e.target));
      });
    },
    { rootMargin: "-45% 0px -45% 0px" }
  );
  projects.forEach((p) => observer.observe(p));
})();
