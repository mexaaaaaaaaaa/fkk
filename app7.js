/* Doodle aesthetic layer — patterns adapted from 21st.dev finds:
   Doodle Callout (id 32677), Handwriting Text (id 25777),
   Marquee (id 10277), Number Ticker (id 20459),
   Doodle Typography highlight (id 43515). Own vanilla code. */
(function () {
  "use strict";
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* --- Doodle marquee: turn the static systems strip into a slow
         infinite marquee with hand-drawn separators. --- */
  var strip = document.querySelector(".systems-strip");
  if (strip && !strip.dataset.doodleMarquee) {
    strip.dataset.doodleMarquee = "1";
    var words = Array.prototype.map.call(strip.querySelectorAll("span"), function (s) { return s.textContent.trim(); });
    var doodles = [
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/></svg>',
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4c2.6 3.1 2.6 6.9 0 9.6C9.4 10.9 9.4 7.1 12 4Z"/><path d="M5 15c3.4-1 6.4.6 7.8 3.6C9.6 19.4 6.6 18 5 15Z"/><path d="M19 15c-3.4-1-6.4.6-7.8 3.6 3.2.8 6.2-.6 7.8-3.6Z"/></svg>',
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 18c4-1 3-6 7-7 3.4-.9 5 2 9-2"/><path d="M16.5 8.5 20 9l-.6 3.4"/></svg>',
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/></svg>'
    ];
    var seq = words.map(function (w, i) {
      return '<span class="dm-word">' + w + '</span><span class="dm-doodle" aria-hidden="true">' + doodles[i % doodles.length] + "</span>";
    }).join("");
    strip.innerHTML =
      '<div class="dm-track"><div class="dm-seq">' + seq + '</div><div class="dm-seq" aria-hidden="true">' + seq + "</div></div>";
    strip.classList.add("doodle-marquee");
    if (reduced) strip.classList.add("dm-static");
  }

  /* --- Reveal-on-view for doodle callout, marker squiggle, divider --- */
  var revealables = document.querySelectorAll(".doodle-callout, .doodle-mark, .sketch-divider");
  if ("IntersectionObserver" in window && !reduced) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("is-drawn"); io.unobserve(e.target); }
      });
    }, { threshold: 0.35 });
    revealables.forEach(function (el) { io.observe(el); });
  } else {
    revealables.forEach(function (el) { el.classList.add("is-drawn"); });
  }

  /* --- Number ticker: count real stat values up when they render.
         Only animates plain integers; anything else is left untouched. --- */
  function ticker(el) {
    if (el.dataset.ticked) return;
    var raw = el.textContent.trim().replace(/,/g, "");
    if (!/^\d+$/.test(raw)) return;
    var target = parseInt(raw, 10);
    if (!isFinite(target) || target <= 0) return;
    el.dataset.ticked = "1";
    if (reduced) return;
    var start = null, dur = 900;
    function frame(ts) {
      if (!start) start = ts;
      var p = Math.min(1, (ts - start) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased).toLocaleString("en-IN");
      if (p < 1) requestAnimationFrame(frame);
      else el.textContent = target.toLocaleString("en-IN");
    }
    requestAnimationFrame(frame);
  }
  var stats = document.getElementById("publicStats");
  if (stats) {
    var scan = function () { stats.querySelectorAll(".stat-card > div, .stat-value").forEach(ticker); };
    scan();
    if ("MutationObserver" in window) {
      new MutationObserver(scan).observe(stats, { childList: true, subtree: true });
    }
  }
})();
