/* Visible aesthetic layer — 21st.dev finds adapted in own vanilla code:
   Aurora Background #1120 (unlocked, code read), Spotlight Card #2487
   (unlocked, code read), Magnetic Button #26725, Shiny Button #27265,
   Bento Grid #47373, Floating Dock #18014, Text Reveal #19257,
   Tilt #1448, Glowing Effect #1567, Scroll Progress #18717,
   Particle Hero #9608. Charcoal + baby-pink, no neon. */
(function () {
  "use strict";
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = window.matchMedia && window.matchMedia("(hover:hover) and (pointer:fine)").matches;
  var small = window.innerWidth < 640;

  /* --- Falling petals in the hero (particle hero, sakura version) --- */
  var petalBox = document.querySelector(".hero-petals");
  if (petalBox && !reduced) {
    var count = small ? 8 : 20;
    for (var i = 0; i < count; i++) {
      var p = document.createElement("span");
      p.className = "petal";
      var size = 7 + Math.random() * 11;
      p.style.width = size + "px";
      p.style.height = size * 0.82 + "px";
      p.style.left = Math.random() * 100 + "%";
      p.style.animationDuration = 7 + Math.random() * 8 + "s";
      p.style.animationDelay = -Math.random() * 12 + "s";
      p.style.setProperty("--sway", (20 + Math.random() * 60) + "px");
      p.style.opacity = String(0.35 + Math.random() * 0.55);
      petalBox.appendChild(p);
    }
  }

  /* --- Spotlight cards: pink glow follows the cursor inside the card
         (Spotlight Card #2487 pattern: --x/--y custom properties) --- */
  var spotSel = ".feature-card,.module-card,.access-card,.step-card,.integr-tile,.stat-card,.free-card,.compare-card,.tool-card";
  document.querySelectorAll(spotSel).forEach(function (el) { el.setAttribute("data-spotlight", ""); });
  if (fine && !reduced) {
    document.addEventListener("pointermove", function (ev) {
      var card = ev.target.closest && ev.target.closest("[data-spotlight]");
      if (!card) return;
      var r = card.getBoundingClientRect();
      card.style.setProperty("--mx", (ev.clientX - r.left) + "px");
      card.style.setProperty("--my", (ev.clientY - r.top) + "px");
    }, { passive: true });
  }

  /* --- Tilt: live console + feature cards lean toward the cursor --- */
  function tilt(el, max) {
    if (!el || !fine || reduced) return;
    el.addEventListener("pointermove", function (ev) {
      var r = el.getBoundingClientRect();
      var dx = (ev.clientX - r.left) / r.width - 0.5;
      var dy = (ev.clientY - r.top) / r.height - 0.5;
      el.style.setProperty("--tilt-x", (-dy * max).toFixed(2) + "deg");
      el.style.setProperty("--tilt-y", (dx * max).toFixed(2) + "deg");
    }, { passive: true });
    el.addEventListener("pointerleave", function () {
      el.style.setProperty("--tilt-x", "0deg");
      el.style.setProperty("--tilt-y", "0deg");
    });
  }
  tilt(document.getElementById("liveConsole"), 5);
  document.querySelectorAll(".feature-card,.module-card").forEach(function (el) { tilt(el, 3.5); });

  /* --- Magnetic shiny primary buttons --- */
  if (fine && !reduced) {
    document.querySelectorAll("[data-magnetic]").forEach(function (btn) {
      btn.addEventListener("pointermove", function (ev) {
        var r = btn.getBoundingClientRect();
        var dx = ev.clientX - (r.left + r.width / 2);
        var dy = ev.clientY - (r.top + r.height / 2);
        btn.style.transform = "translate(" + dx * 0.22 + "px," + dy * 0.32 + "px)";
      }, { passive: true });
      btn.addEventListener("pointerleave", function () { btn.style.transform = ""; });
    });
  }

  /* --- Cursor glow + occasional petal trail (desktop only) --- */
  if (fine && !reduced) {
    var glow = document.createElement("div");
    glow.className = "cursor-glow";
    glow.setAttribute("aria-hidden", "true");
    document.body.appendChild(glow);
    var gx = -400, gy = -400, tx = gx, ty = gy, lastTrail = 0;
    document.addEventListener("pointermove", function (ev) {
      tx = ev.clientX; ty = ev.clientY;
      var now = performance.now();
      if (now - lastTrail > 130 && ev.target.closest && ev.target.closest(".hero")) {
        lastTrail = now;
        var t = document.createElement("span");
        t.className = "petal-trail";
        t.style.left = ev.clientX + "px";
        t.style.top = ev.clientY + "px";
        document.body.appendChild(t);
        setTimeout(function () { t.remove(); }, 1100);
      }
    }, { passive: true });
    (function loop() {
      gx += (tx - gx) * 0.14; gy += (ty - gy) * 0.14;
      glow.style.transform = "translate(" + (gx - 210) + "px," + (gy - 210) + "px)";
      requestAnimationFrame(loop);
    })();
  }

  /* --- Text reveal: section headings rise word by word --- */
  var heads = document.querySelectorAll(".section-head h2, .final-cta h2");
  heads.forEach(function (h) {
    if (h.dataset.reveal) return;
    h.dataset.reveal = "1";
    var words = h.textContent.trim().split(/\s+/);
    h.textContent = "";
    words.forEach(function (w, i) {
      var s = document.createElement("span");
      s.className = "reveal-word";
      s.style.setProperty("--rw-d", i * 55 + "ms");
      s.textContent = w;
      h.appendChild(s);
      h.appendChild(document.createTextNode(" "));
    });
  });
  if ("IntersectionObserver" in window && !reduced) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("reveal-in"); io.unobserve(e.target); }
      });
    }, { threshold: 0.4 });
    heads.forEach(function (h) { io.observe(h); });
  } else {
    heads.forEach(function (h) { h.classList.add("reveal-in"); });
  }
})();
