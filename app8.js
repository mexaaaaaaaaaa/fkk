/* 21st.dev aesthetic system layer — patterns adapted from category finds:
   Buttons Hover#6481/Mask#31774, Navbar#2046, Liquid Glass#3206/#48638,
   Scroll Reveal#18675, Announcement Banner#357, FAQ Accordion#29230,
   CTA#19857, Integrations#22100, Comparison#26827, Border Beam#28347.
   Own vanilla code, 0 unlocks spent. */
(function () {
  "use strict";
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Announcement bar dismiss (remembered) */
  var bar = document.getElementById("announceBar");
  if (bar) {
    try {
      if (localStorage.getItem("pn-announce-free") === "1") bar.hidden = true;
    } catch (e) { /* private mode */ }
    var close = bar.querySelector(".announce-close");
    if (close) close.addEventListener("click", function () {
      bar.hidden = true;
      try { localStorage.setItem("pn-announce-free", "1"); } catch (e) { /* ignore */ }
    });
  }

  /* Scroll reveal: sections + cards rise in, staggered within a grid */
  var SEL = ".section-head,.feature-card,.access-card,.step-card,.report-card," +
    ".integr-tile,.faq-item,.free-card,.compare-card,.final-cta,.tool-card,.cmd-card";
  var io = null;
  if ("IntersectionObserver" in window && !reduced) {
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("sr-in"); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
  }
  function scan(root) {
    (root || document).querySelectorAll(SEL).forEach(function (el, i) {
      if (el.dataset.sr) return;
      el.dataset.sr = "1";
      el.classList.add("sr");
      el.style.setProperty("--sr-d", (Math.min(i % 4, 3) * 70) + "ms");
      if (io) io.observe(el); else el.classList.add("sr-in");
    });
  }
  scan(document);
  if ("MutationObserver" in window) {
    var pending = false;
    new MutationObserver(function () {
      if (pending) return;
      pending = true;
      setTimeout(function () { pending = false; scan(document); }, 250);
    }).observe(document.body, { childList: true, subtree: true });
  }

  /* Button ripple (primary/ghost/danger), pointer-fine only, motion-safe */
  if (!reduced) {
    document.addEventListener("pointerdown", function (ev) {
      var btn = ev.target.closest && ev.target.closest(".btn");
      if (!btn || btn.disabled) return;
      var r = btn.getBoundingClientRect();
      var ink = document.createElement("span");
      ink.className = "btn-ripple";
      var size = Math.max(r.width, r.height) * 2;
      ink.style.width = ink.style.height = size + "px";
      ink.style.left = (ev.clientX - r.left - size / 2) + "px";
      ink.style.top = (ev.clientY - r.top - size / 2) + "px";
      btn.appendChild(ink);
      setTimeout(function () { ink.remove(); }, 650);
    }, { passive: true });
  }
})();
