// Dark is the default. Loaded in <head> so a saved light choice applies before the page paints.
(function () {
  const root = document.documentElement;

  function saved() {
    try { return localStorage.getItem("theme"); } catch (e) { return null; }
  }

  function apply(theme) {
    const light = theme === "light";
    if (light) root.dataset.theme = "light";
    else delete root.dataset.theme;
    const button = document.querySelector(".hall");
    if (button) {
      button.setAttribute("aria-pressed", String(!light));
      button.title = light ? "Switch to dark mode" : "Switch to light mode";
    }
  }

  apply(saved());

  document.addEventListener("DOMContentLoaded", () => {
    apply(root.dataset.theme);
    document.querySelector(".hall").addEventListener("click", () => {
      const next = root.dataset.theme === "light" ? "dark" : "light";
      apply(next);
      try { localStorage.setItem("theme", next); } catch (e) { /* choice lasts for this page only */ }
    });
  });

  // Coming back with the browser's Back button can restore a page with an older choice.
  window.addEventListener("pageshow", (e) => { if (e.persisted) apply(saved()); });
})();
