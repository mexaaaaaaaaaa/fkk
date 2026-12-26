/* Petalnodes doodle-crew footer — vanilla port of doodle-crew-footer.tsx.
   Giant dry-brush PETALNODES wordmark, crew living on the letters, eyes follow
   the pointer, line-boil filters, falling doodles. No deps, inline SVG. */
(function () {
  "use strict";
  var root = document.getElementById("doodleCrewFooter");
  if (!root) return;
  var footer = root.closest(".site-footer") || root.parentElement;

  /* ---- pure helpers (ported) ---- */
  function hash(n) { var s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function layoutWord(advances, tracking, fontSize) {
    var x = [], w = [], at = 0, gap = (isFinite(tracking) ? tracking : 0) * fontSize;
    for (var i = 0; i < advances.length; i++) {
      var a = isFinite(advances[i]) && advances[i] > 0 ? advances[i] : 0;
      x.push(at); w.push(a); at += a + (i < advances.length - 1 ? gap : 0);
    }
    return { x: x, w: w, width: Math.max(0, at) };
  }
  function seatPoint(seat, letterX, letterW, cap, offset, scale) {
    var x = letterX + letterW * (0.5 + (isFinite(offset) ? offset : 0));
    if (seat === "top") return { x: x, y: -cap };
    if (seat === "behind") return { x: x, y: -cap + 30 * scale };
    return { x: x, y: 0 };
  }
  function lookAt(ex, ey, tx, ty, max, reach) {
    var dx = tx - ex, dy = ty - ey, d = Math.hypot(dx, dy);
    if (!isFinite(d) || d < 1e-6 || max <= 0) return { x: 0, y: 0 };
    var k = (max * Math.min(1, d / Math.max(1e-6, reach))) / d;
    return { x: dx * k, y: dy * k };
  }
  function stepFloater(f, dt, t, w, h, px, py, radius, rand) {
    var step = clamp(isFinite(dt) ? dt : 0, 0, 0.05), m = 40;
    if (f.pop > 0) {
      f.pop -= step;
      if (f.pop <= 0) { f.pop = 0; f.x = rand() * w; f.y = -m; f.vx = 0; f.vy = f.fall; }
      return f;
    }
    var sway = Math.sin(t * 0.7 + f.phase) * 14;
    if (isFinite(px) && isFinite(py) && radius > 0) {
      var dx = f.x - px, dy = f.y - py, d = Math.hypot(dx, dy);
      if (d < radius && d > 0.01) {
        var k = (1 - d / radius) * (1 - d / radius) * 2400;
        f.vx += (dx / d) * k * step; f.vy += (dy / d) * k * step;
        f.vr += (dx > 0 ? 1 : -1) * k * 0.004 * step;
      }
    }
    var ease = Math.min(1, step * 2.4);
    f.vx += (sway - f.vx) * ease;
    f.vy += (f.fall - f.vy) * ease;
    f.vr += (Math.sin(f.phase * 3) * 18 - f.vr) * Math.min(1, step * 0.8);
    f.x += f.vx * step; f.y += f.vy * step;
    f.rot = (f.rot + f.vr * step) % 360;
    if (f.y > h + m) { f.y = -m; f.x = rand() * w; }
    else if (f.y < -m * 3) { f.y = h + m; }
    if (f.x < -m) f.x = w + m; else if (f.x > w + m) f.x = -m;
    return f;
  }
  function timeline(letters, crew, words, actions) {
    var L = Math.max(0, Math.floor(letters) || 0), C = Math.max(0, Math.floor(crew) || 0);
    var W = Math.max(0, Math.floor(words) || 0), A = Math.max(0, Math.floor(actions) || 0);
    var letter = function (i) { return 160 + i * 80; };
    var crewStart = letter(Math.max(0, L - 1)) + 420;
    var member = function (j) { return crewStart + j * 130; };
    var doodles = crewStart + Math.max(0, C - 1) * 130 * 0.5;
    var copy = crewStart + 260;
    var word = function (k) { return copy + k * 45; };
    var actionsStart = word(W) + 120;
    var action = function (k) { return actionsStart + k * 110; };
    var total = Math.max(member(Math.max(0, C - 1)) + 720, action(Math.max(0, A - 1)) + 600, letter(Math.max(0, L - 1)) + 560);
    return { ground: 60, letter: letter, crewStart: crewStart, member: member, doodles: doodles, word: word, action: action, total: total };
  }

  /* ---- crew + doodle art (converted from the TSX drawings) ---- */
  var ART = {"yeti": {"k": 1.0, "box": {"l": -72.0, "r": 60.0, "t": -140.0, "b": 6.0}, "seat": "front", "eyes": [{"x": -15.0, "y": -86.0, "r": 8.0, "pupil": 3.6, "max": 3.6}, {"x": 13.0, "y": -88.0, "r": 8.0, "pupil": 3.6, "max": 3.6}], "idle": null, "body": "<ellipse class=\"dcf-shadow\" cx=\"0\" cy=\"2\" rx=\"54\" ry=\"5\" /><path d=\"M-40 -92 C-62 -92 -70 -76 -68 -56 L-66 -30 C-64 -18 -54 -16 -44 -20 Z\" /><path d=\"M-40 -92 C-62 -92 -70 -76 -68 -56 L-66 -30 C-64 -18 -54 -16 -44 -20 Z\" fill=\"__HATCH__\" stroke=\"none\" /><path class=\"n\" d=\"M-67 -64 C-58 -59 -50 -59 -43 -64\" /><path d=\"M-30 -104 C-40 -112 -44 -124 -40 -138 C-32 -129 -22 -122 -13 -114 Z\" /><path d=\"M18 -114 C26 -124 36 -130 47 -133 C45 -120 41 -110 32 -101 Z\" /><path class=\"n\" d=\"M-38 -124 L-28 -119 M39 -125 L33 -116\" /><path d=\"M-44 -2 C-54 -28 -54 -66 -42 -90 C-32 -110 -14 -118 2 -118 C22 -118 40 -108 48 -88 C58 -64 58 -28 48 -2 C30 4 -26 4 -44 -2 Z\" /><path d=\"M40 -96 C54 -66 54 -30 46 -4 C40 -2 34 -1 30 0 C40 -30 42 -64 33 -101 Z\" fill=\"__HATCH__\" stroke=\"none\" /><path class=\"n\" d=\"M-7 -117 C-5 -126 1 -128 3 -120 C5 -127 11 -126 11 -116\" /><path class=\"n thin\" d=\"M-14 -24 l-3 4 M8 -40 l3 4 M14 -46 l3 3 M20 -30 l3 3\" /><path class=\"n\" d=\"M-48 -62 C-22 -50 10 -32 49 -26 M-50 -52 C-24 -40 8 -22 49 -16\" /><rect x=\"-12\" y=\"-46\" width=\"15\" height=\"13\" rx=\"2.5\" transform=\"rotate(26 -4.5 -39.5)\" /><path d=\"M-46 -60 C-62 -50 -63 -29 -51 -19 C-45 -15 -38 -19 -40 -28 C-43 -36 -40 -46 -36 -52\" /><path d=\"M46 -58 C61 -46 61 -26 51 -18 C45 -14 38 -18 40 -26 C43 -34 41 -44 37 -50\" /><path d=\"M-37 -2 C-41 -14 -23 -19 -16 -7 C-14 0 -26 4 -37 -2 Z\" /><path d=\"M37 -2 C41 -14 23 -19 16 -7 C14 0 26 4 37 -2 Z\" /><path class=\"n thin\" d=\"M-30 -4 l1 -4 M-24 -3 l1 -4 M30 -4 l-1 -4 M24 -3 l-1 -4\" /><path class=\"n\" d=\"M-23 -98 L-9 -96 M6 -98 L20 -100\" /><path class=\"n\" d=\"M-12 -70 C-6 -64 6 -64 12 -71\" /><path d=\"M3 -66.5 L5.5 -60 L8 -67.5 Z\" />", "front": ""}, "kid": {"k": 1.28, "box": {"l": -30.0, "r": 30.0, "t": -88.0, "b": 42.0}, "seat": "top", "eyes": [{"x": -6.0, "y": -58.0, "r": 0.0, "pupil": 2.5, "max": 1.8}, {"x": 6.5, "y": -58.0, "r": 0.0, "pupil": 2.5, "max": 1.8}], "idle": null, "body": "<path d=\"M-15 -6 L-3 -6 C-3 8 -5 20 -6 30 L-15 30 C-15 18 -16 6 -15 -6 Z\" /><path d=\"M3 -6 L15 -6 C17 6 19 16 22 27 L12 30 C10 18 6 6 3 -6 Z\" /><path d=\"M3 -6 L15 -6 C17 6 19 16 22 27 L12 30 C10 18 6 6 3 -6 Z\" fill=\"__HATCH__\" stroke=\"none\" /><path class=\"k\" d=\"M-17 30 C-20 34 -20 40 -14 41 L-2 41 C2 40 0 34 -5 30 Z\" /><path class=\"k\" d=\"M11 29 C8 34 10 40 16 40 L26 38 C29 36 27 30 22 27 Z\" /><path d=\"M-20 -4 C-22 -20 -18 -38 -10 -44 L10 -44 C18 -38 22 -20 20 -4 Z\" /><path class=\"n thick\" d=\"M-19.5 -14 L19.5 -14 M-18.5 -26 L18.5 -26 M-14 -36 L14 -36\" /><path class=\"n\" d=\"M-18 -36 C-28 -28 -30 -14 -26 -5\" /><circle cx=\"-26\" cy=\"-3\" r=\"4\" /><path class=\"n\" d=\"M18 -36 C27 -30 30 -18 28 -7\" /><circle cx=\"28\" cy=\"-4\" r=\"4\" /><circle cx=\"-17\" cy=\"-58\" r=\"4\" /><circle cx=\"17\" cy=\"-58\" r=\"4\" /><circle cx=\"0\" cy=\"-60\" r=\"17\" /><path class=\"n thin\" d=\"M-11 -52 l2 -2 M-8 -52 l2 -2 M8 -52 l2 -2 M11 -52 l2 -2\" /><path class=\"n\" d=\"M-5 -50 C-2 -47 2 -47 5 -50\" /><path d=\"M-15 -70 C-14 -87 14 -87 15 -70 Z\" /><path d=\"M-27 -68 C-16 -75 16 -75 27 -68 C18 -63 -18 -63 -27 -68 Z\" /><path class=\"n thick\" d=\"M-14.5 -74 C-6 -77 6 -77 14.5 -74\" />", "front": ""}, "bird": {"k": 1.22, "box": {"l": -34.0, "r": 30.0, "t": -62.0, "b": 2.0}, "seat": "top", "eyes": [{"x": 3.0, "y": -30.0, "r": 4.6, "pupil": 2.3, "max": 2.0}, {"x": 12.0, "y": -31.0, "r": 4.6, "pupil": 2.3, "max": 2.0}], "idle": "dcf-peck", "body": "<path class=\"n\" d=\"M-5 0 L-5 -7 M-9 0 L-1 0 M5 0 L5 -7 M1 0 L9 0\" /><path d=\"M-17 -16 C-26 -18 -31 -14 -33 -9 C-26 -10 -20 -8 -15 -10 Z\" /><path d=\"M-18 -14 C-20 -30 -10 -40 2 -40 C16 -40 22 -28 20 -16 C18 -6 8 -4 0 -4 C-10 -4 -17 -8 -18 -14 Z\" /><path d=\"M-11 -25 C-3 -26 1 -18 -3 -13 C-9 -12 -15 -17 -11 -25 Z\" fill=\"__HATCH__\" /><path class=\"o\" d=\"M19 -30 L29 -27 L19 -23 Z\" /><path class=\"a\" d=\"M-3 -38 L4 -59 L12 -37 Z\" /><path class=\"n thin\" d=\"M-1 -44 L10 -46 M1 -51 L8 -52\" /><circle cx=\"4\" cy=\"-60\" r=\"2.8\" />", "front": ""}, "cat": {"k": 1.06, "box": {"l": -30.0, "r": 52.0, "t": -110.0, "b": 4.0}, "seat": "front", "eyes": [{"x": 10.0, "y": -76.0, "r": 6.0, "pupil": 2.8, "max": 2.6}], "idle": null, "body": "<ellipse class=\"dcf-shadow\" cx=\"4\" cy=\"2\" rx=\"32\" ry=\"4\" /><g class=\"dcf-tail\"><path d=\"M18 -4 C42 -4 52 -24 46 -44 C44 -51 36 -53 34 -46 C40 -30 34 -16 16 -14 Z\" /><path class=\"n thin\" d=\"M40 -16 l5 4 M45 -30 l6 1 M43 -42 l6 -3\" /></g><path d=\"M-22 0 C-28 -18 -24 -42 -14 -52 L14 -52 C24 -42 28 -18 22 0 C10 3 -10 3 -22 0 Z\" /><path d=\"M14 -46 C24 -36 26 -16 22 0 C18 1 14 2 12 2 C16 -14 16 -32 10 -46 Z\" fill=\"__HATCH__\" stroke=\"none\" /><path class=\"n\" d=\"M-8 -30 L-9 -1 M8 -30 L9 -1\" /><path d=\"M-16 1 C-16 -5 -3 -5 -3 1 Z M3 1 C3 -5 16 -5 16 1 Z\" /><path class=\"a\" d=\"M-18 -55 C-6 -49 6 -49 18 -55 L17 -46 C6 -40 -6 -40 -17 -46 Z\" /><path class=\"a\" d=\"M9 -45 L18 -32 L6 -37 Z\" /><path d=\"M-22 -86 L-25 -107 L-7 -96 Z\" /><path d=\"M8 -96 L23 -108 L22 -86 Z\" /><path class=\"n thin\" d=\"M-20 -92 L-21 -101 M18 -101 L18 -92\" /><path d=\"M-26 -70 C-28 -88 -16 -98 0 -98 C16 -98 28 -88 26 -70 C24 -56 12 -50 0 -50 C-12 -50 -24 -56 -26 -70 Z\" /><path class=\"n thin\" d=\"M-4 -97 L-3 -90 M3 -97 L3 -91\" /><path class=\"n\" d=\"M-26 -80 C-14 -83 4 -87 25 -93\" /><ellipse class=\"k\" cx=\"-10\" cy=\"-76\" rx=\"7.5\" ry=\"6.5\" /><path class=\"k\" d=\"M-2.5 -68 L2.5 -68 L0 -64.5 Z\" /><path class=\"n\" d=\"M0 -64.5 C-1 -60.5 -5 -60.5 -6 -62.5 M0 -64.5 C1 -60.5 5 -60.5 6 -62.5\" /><path class=\"n thin\" d=\"M-15 -66 L-29 -68 M-15 -63 L-28 -59 M15 -66 L29 -68 M15 -63 L28 -59\" />", "front": ""}, "ghost": {"k": 1.3, "box": {"l": -26.0, "r": 26.0, "t": -70.0, "b": 0.0}, "seat": "behind", "eyes": [{"x": -8.0, "y": -44.0, "r": 6.5, "pupil": 3.2, "max": 3.0}, {"x": 9.0, "y": -44.0, "r": 6.5, "pupil": 3.2, "max": 3.0}], "idle": "dcf-bob", "body": "<path d=\"M-23 -14 L-23 -40 C-23 -59 -12 -67 0 -67 C12 -67 23 -59 23 -40 L23 -14 C12 -10 -12 -10 -23 -14 Z\" /><path d=\"M13 -61 C21 -54 23 -46 23 -36 L23 -15 L15 -13 L15 -36 C15 -46 15 -54 13 -61 Z\" fill=\"__HATCH__\" stroke=\"none\" /><path class=\"n thin\" d=\"M-16 -56 C-12 -61 -6 -63 -2 -63\" /><path class=\"k\" d=\"M-5 -33 C-3 -27 4 -27 6 -33 Z\" /><path class=\"n thin\" d=\"M-17 -35 l3 -2 M-14 -34 l3 -2 M14 -35 l3 -2 M17 -34 l3 -2\" />", "front": "<path d=\"M-25 -32 C-27 -38 -21 -42 -17 -38 C-15 -42 -10 -41 -10 -36 L-11 -30 C-15 -28 -22 -28 -25 -32 Z\" /><path d=\"M25 -32 C27 -38 21 -42 17 -38 C15 -42 10 -41 10 -36 L11 -30 C15 -28 22 -28 25 -32 Z\" />"}, "mushroom": {"k": 1.12, "box": {"l": -27.0, "r": 27.0, "t": -56.0, "b": 4.0}, "seat": "front", "eyes": [{"x": -4.5, "y": -16.0, "r": 0.0, "pupil": 1.9, "max": 1.3}, {"x": 4.5, "y": -16.0, "r": 0.0, "pupil": 1.9, "max": 1.3}], "idle": "dcf-sway", "body": "<ellipse class=\"dcf-shadow\" cx=\"0\" cy=\"2\" rx=\"18\" ry=\"3\" /><path class=\"n\" d=\"M-10 -15 L-17 -9 M10 -15 L17 -11\" /><path d=\"M-10 0 C-12 -10 -10 -22 -8 -28 L8 -28 C10 -22 12 -10 10 0 C4 2 -4 2 -10 0 Z\" /><path d=\"M5 -27 C9 -20 11 -10 10 0 C8 1 6 1.5 4 1.5 C6 -8 6 -18 2 -27 Z\" fill=\"__HATCH__\" stroke=\"none\" /><path class=\"r\" d=\"M-25 -28 C-27 -45 -12 -55 0 -55 C12 -55 27 -45 25 -28 C14 -23 -14 -23 -25 -28 Z\" /><circle cx=\"-12\" cy=\"-40\" r=\"4.2\" /><circle cx=\"6\" cy=\"-46\" r=\"3.4\" /><circle cx=\"15\" cy=\"-34\" r=\"3\" /><circle cx=\"-2\" cy=\"-33\" r=\"2.4\" /><path class=\"n\" d=\"M-2 -10 C-1 -8 1 -8 2 -10\" />", "front": ""}};
  var DOODLE_ART = {"flame": "<path fill=\"#ff7a1a\" d=\"M0 14 C-9 14 -12 6 -10 0 C-8 -5 -4 -6 -4 -12 C1 -9 3 -5 2 -1 C4 -3 5 -6 5 -8 C10 -3 11 4 8 9 C6 12 3 14 0 14 Z\" /><path fill=\"#ffd23f\" d=\"M0 11.5 C-4 11.5 -6 8 -5 5 C-4 2 -1 1 -1 -3 C2 -1 4 3 3 6 C4 5 5 4 5 3 C7 6 5 11.5 0 11.5 Z\" />", "sandwich": "<path fill=\"#f2c48d\" d=\"M-13 5 L13 5 L12.5 9.5 C4 11 -4 11 -12.5 9.5 Z\" /><path fill=\"#ffd23f\" d=\"M-12 2 L12 2 L11 5 L5 5 L3 9 L1 5 L-12 5 Z\" /><path fill=\"none\" stroke=\"#5fb247\" stroke-width=\"2.6\" d=\"M-13 1 q2.2 2.4 4.4 0 q2.2 2.4 4.4 0 q2.2 2.4 4.4 0 q2.2 2.4 4.4 0 q2.2 2.4 4.4 0 q2.2 2.4 4.4 0\" /><path fill=\"#f2c48d\" d=\"M-13 -1 C-14 -8 -10 -11 -6 -10 C-3 -13.5 3 -13.5 6 -10 C10 -11 14 -8 13 -1 Z\" /><path fill=\"none\" stroke-width=\"1.2\" d=\"M-6 -6 l1.5 -1 M0 -8 l1.5 -1 M6 -6 l1.5 -1\" />", "star": "<path fill=\"#ffd23f\" d=\"M0 -13 L3.6 -4.4 L13 -4 L5.8 2.2 L8.2 12 L0 6.6 L-8.2 12 L-5.8 2.2 L-13 -4 L-3.6 -4.4 Z\" />", "heart": "<path fill=\"#ff5c7a\" d=\"M0 11 C-6 6 -13 1 -13 -5 C-13 -10 -8 -13 -4 -11 C-2 -10 -1 -8 0 -6 C1 -8 2 -10 4 -11 C8 -13 13 -10 13 -5 C13 1 6 6 0 11 Z\" />", "bolt": "<path fill=\"#ffd23f\" d=\"M3 -14 L-8 2 L-1 2 L-4 14 L8 -3 L1 -3 Z\" />", "sparkle": "<path fill=\"#8fdcff\" d=\"M0 -13 C1 -4 4 -1 13 0 C4 1 1 4 0 13 C-1 4 -4 1 -13 0 C-4 -1 -1 -4 0 -13 Z\" />", "spiral": "<path fill=\"none\" d=\"M0 0 C2 -2 4 0 3 3 C1 6 -4 5 -5 1 C-6 -4 -1 -8 4 -7 C9 -5 10 2 7 6\" />", "plane": "<path class=\"dcf-paperfill\" d=\"M-13 -1 L13 -10 L4 12 L0 3 Z\" /><path fill=\"none\" d=\"M0 3 L13 -10 M0 3 L-2 9 L2 5\" />"};
  var CREW = [
    { kind: "yeti", letter: 0, seat: "front", offset: -0.32, name: "Bruno", says: "209 commands, no prefix needed. Type !help to see them all." },
    { kind: "bird", letter: 1, seat: "top", offset: 0.02, name: "Pip", says: "Anti-nuke watches mass bans, deletions and role changes, and locks the actor down." },
    { kind: "mushroom", letter: 2, seat: "front", offset: 0.12, scale: 0.95, name: "Morel", says: "Tickets with claiming, transfers, ratings and HTML transcripts." },
    { kind: "kid", letter: 4, seat: "top", offset: -0.05, name: "Juno", says: "Music, leveling and economy are included, not paid extras." },
    { kind: "ghost", letter: 7, seat: "behind", offset: 0, name: "Boo", says: "Welcome messages, verification and auto-roles for new members." },
    { kind: "cat", letter: 9, seat: "front", offset: 0.28, flip: true, name: "Patch", says: "Every feature is free. Sign in with Discord and control it from this dashboard." }
  ];
  var DOODLE_KINDS = ["flame", "sandwich", "star", "flame", "heart", "sandwich", "bolt", "sparkle"];
  var DOODLE_COUNT = 12;
  var WORD = "PETALNODES";
  var FONT_SIZE = 200;
  var FONT = '"Arial Black","Inter Display",Inter,"Helvetica Neue",Helvetica,Arial,sans-serif';
  var TRACKING = -0.02;
  var UID = "dcf";

  var taglineEl = footer.querySelector(".footer-tagline");
  var TAGLINE = taglineEl ? taglineEl.textContent.trim() :
    "The Petalnodes Discord bot — security, support and community tools that grow with your server.";
  var ACTIONS = [
    { label: "Login with Discord", href: "/api/auth/login", icon: "bolt", variant: "solid" },
    { label: "Join Discord", href: "https://discord.gg/GS3wuc4HGk", icon: "heart", variant: "outline", external: true }
  ];

  function estimate(word) {
    return {
      advances: Array.from(word).map(function (c) {
        return (c === " " ? 0.3 : /[IJ1]/.test(c) ? 0.42 : /[MW]/.test(c) ? 0.98 : 0.76) * FONT_SIZE;
      }),
      cap: 0.73 * FONT_SIZE
    };
  }
  function measure(word) {
    var ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return null;
    ctx.font = "900 " + FONT_SIZE + "px " + FONT;
    var chars = Array.from(word), advances = [], prev = 0;
    for (var i = 0; i < chars.length; i++) {
      var wNow = ctx.measureText(chars.slice(0, i + 1).join("")).width;
      advances.push(wNow - prev); prev = wNow;
    }
    var m = ctx.measureText(word.replace(/\s/g, "") || "H");
    var cap = m.actualBoundingBoxAscent > 0 ? m.actualBoundingBoxAscent : 0.73 * FONT_SIZE;
    return { advances: advances, cap: cap };
  }

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var play = false, startAt = 0, visible = false;
  var placed = [], view = null, tl = null;
  var svgEl = null, worldEl = null, crewLayers = [], eyeRefs = [], doodleEls = [];
  var sim = { floaters: [], w: 0, h: 0, px: NaN, py: NaN, inside: false, gaze: [], seed: 1 };
  var talkTimer = 0;

  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"); }

  function crewSvg(p, part) {
    var art = p.art, inner = "";
    if (part === "body") {
      inner = art.body.split("__HATCH__").join("url(#" + UID + "-hatch)");
      art.eyes.forEach(function (eye, e) {
        inner += '<g data-eye="' + p.i + "-" + e + '">';
        if (eye.r > 0) inner += '<circle cx="' + eye.x + '" cy="' + eye.y + '" r="' + eye.r + '"/>';
        inner += '<g data-pupil="' + p.i + "-" + e + '"><circle class="k" cx="' + eye.x + '" cy="' + eye.y +
          '" r="' + eye.pupil + '"/><circle class="dcf-glint" cx="' + (eye.x + eye.pupil * 0.35) +
          '" cy="' + (eye.y - eye.pupil * 0.4) + '" r="' + (eye.pupil * 0.32) + '"/></g></g>';
      });
    } else {
      inner = art.front || "";
    }
    if (!inner) return "";
    return '<g transform="translate(' + p.x.toFixed(2) + " " + p.y.toFixed(2) + ") scale(" +
      (p.scale * p.flip).toFixed(4) + " " + p.scale.toFixed(4) + ')">' +
      '<g class="dcf-arrive dcf-arrive-' + p.seat + '" style="--d:' + tl.member(p.i) + 'ms">' +
      '<g class="dcf-hopper" data-hopper="' + p.i + '">' +
      '<g class="dcf-art' + (art.idle ? " " + art.idle : "") + '" style="--i:' + p.i + '">' +
      inner + "</g></g></g></g>";
  }

  function build() {
    var metrics = measure(WORD) || estimate(WORD);
    var layout = layoutWord(metrics.advances, TRACKING, FONT_SIZE);
    var cap = metrics.cap, chars = Array.from(WORD);
    placed = CREW.map(function (m, i) {
      var art = ART[m.kind];
      var li = clamp(Math.floor(m.letter) || 0, 0, chars.length - 1);
      var scale = (cap / 144) * art.k * (m.scale || 1);
      var seat = m.seat || art.seat;
      var p = seatPoint(seat, layout.x[li], layout.w[li], cap, m.offset || 0, scale);
      return { i: i, m: m, art: art, seat: seat, scale: scale, x: p.x, y: p.y, flip: m.flip ? -1 : 1 };
    });
    var l = 0, r = layout.width, t = -cap, b = 30;
    placed.forEach(function (p) {
      var bx = p.flip > 0 ? [p.art.box.l, p.art.box.r] : [-p.art.box.r, -p.art.box.l];
      l = Math.min(l, p.x + bx[0] * p.scale); r = Math.max(r, p.x + bx[1] * p.scale);
      t = Math.min(t, p.y + p.art.box.t * p.scale); b = Math.max(b, p.y + p.art.box.b * p.scale);
    });
    var pad = 24;
    view = { x: l - pad, y: t - pad, w: r - l + pad * 2, h: b - t + pad * 2 };

    var words = TAGLINE.split(/\s+/).filter(Boolean);
    tl = timeline(chars.length, placed.length, words.length, ACTIONS.length);

    /* ground line, grass tufts, pebbles */
    var x0 = view.x + 6, x1 = view.x + view.w - 6, n = 14;
    var gd = "M" + x0.toFixed(1) + " 6";
    for (var k = 1; k <= n; k++) {
      var gx = x0 + ((x1 - x0) * k) / n;
      gd += " Q" + (gx - (x1 - x0) / n / 2).toFixed(1) + " " + (6 + (hash(k * 3.1) - 0.5) * 5).toFixed(1) +
        " " + gx.toFixed(1) + " " + (6 + (hash(k * 7.7) - 0.5) * 2).toFixed(1);
    }
    var tufts = "";
    for (var j = 0; j < 22; j++) {
      var tx = x0 + 20 + hash(j * 11.3) * (x1 - x0 - 40), s = 0.7 + hash(j * 5.9) * 0.6;
      tufts += "M" + tx.toFixed(1) + " 6 l" + (2 * s).toFixed(1) + " " + (-9 * s).toFixed(1) +
        " M" + (tx + 3 * s).toFixed(1) + " 6 l" + (1 * s).toFixed(1) + " " + (-12 * s).toFixed(1) +
        " M" + (tx + 6 * s).toFixed(1) + " 6 l" + (-1 * s).toFixed(1) + " " + (-7 * s).toFixed(1) + " ";
    }
    var pebbles = "";
    for (var q = 0; q < 9; q++) {
      var pr = 2 + hash(q * 9.4) * 2.6;
      pebbles += '<ellipse class="dcf-pebble dcf-fade" cx="' + (x0 + 40 + hash(q * 17.1) * (x1 - x0 - 80)).toFixed(1) +
        '" cy="' + (14 + hash(q * 2.3) * 8).toFixed(1) + '" rx="' + (pr * 1.5).toFixed(1) + '" ry="' + pr.toFixed(1) +
        '" style="--d:' + (tl.ground + 600) + 'ms"/>';
    }

    var defs = "<defs>" +
      '<pattern id="' + UID + '-hatch" width="4.6" height="4.6" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">' +
      '<line x1="0" y1="0" x2="0" y2="4.6" style="stroke:var(--dcf-ink)" stroke-width="1.25"/></pattern>';
    for (var f = 0; f < 3; f++) {
      defs += '<filter id="' + UID + "-boil" + f + '" x="-10%" y="-10%" width="120%" height="120%">' +
        '<feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="' + (f * 7 + 3) + '" result="n"/>' +
        '<feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G"/></filter>';
    }
    defs += '<filter id="' + UID + '-ink" x="-4%" y="-6%" width="108%" height="112%">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="11" result="edge"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="edge" scale="5" xChannelSelector="R" yChannelSelector="G" result="rough"/>' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.018 0.32" numOctaves="2" seed="4" result="streak"/>' +
      '<feColorMatrix in="streak" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -16 5.6" result="streakA"/>' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="1" seed="9" result="speck"/>' +
      '<feColorMatrix in="speck" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -24 7.0" result="speckA"/>' +
      '<feComposite in="streakA" in2="speckA" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="holes"/>' +
      '<feComposite in="rough" in2="holes" operator="out"/></filter></defs>';

    var behind = placed.filter(function (p) { return p.seat === "behind"; });
    var front = placed.filter(function (p) { return p.seat !== "behind"; });

    var letters = chars.map(function (c, i) {
      if (c === " ") return "";
      return '<g class="dcf-letter" style="--d:' + tl.letter(i) + "ms;--r:" + ((hash(i * 2.3) - 0.5) * 9).toFixed(2) + 'deg">' +
        '<g class="dcf-glyph"><text x="' + layout.x[i].toFixed(1) + '" y="0" font-size="' + FONT_SIZE +
        '" font-weight="900" style="font-family:' + FONT + '" filter="url(#' + UID + '-ink)">' + esc(c) + "</text></g>" +
        '<path class="dcf-dust" d="M' + (layout.x[i] - 6) + " -6 l-16 -6 M" + (layout.x[i] - 4) + " -16 l-12 -12 M" +
        (layout.x[i] + layout.w[i] + 6) + " -6 l16 -6 M" + (layout.x[i] + layout.w[i] + 4) + ' -16 l12 -12"/></g>';
    }).join("");

    var hits = placed.map(function (p) {
      var bx = p.flip > 0 ? [p.art.box.l, p.art.box.r] : [-p.art.box.r, -p.art.box.l];
      var top = p.art.box.t, bottom = p.seat === "behind" ? -30 : p.art.box.b;
      return '<rect class="dcf-hit" data-poke="' + p.i + '" x="' + (p.x + bx[0] * p.scale).toFixed(1) +
        '" y="' + (p.y + top * p.scale).toFixed(1) + '" width="' + ((bx[1] - bx[0]) * p.scale).toFixed(1) +
        '" height="' + ((bottom - top) * p.scale).toFixed(1) + '" rx="12" role="button" tabindex="0" aria-label="' +
        esc(p.m.name + ": " + p.m.says) + '"/>';
    }).join("");

    var svg = '<svg class="dcf-svg" viewBox="' + view.x.toFixed(1) + " " + view.y.toFixed(1) + " " +
      view.w.toFixed(1) + " " + view.h.toFixed(1) + '" role="group" aria-label="Petalnodes — meet the crew">' +
      defs +
      '<g data-crew-layer="0"><g class="dcf-ground">' +
      '<path class="dcf-draw" pathLength="1" d="' + gd + '" style="--d:' + tl.ground + 'ms"/>' +
      '<path class="dcf-tufts dcf-fade" d="' + tufts + '" style="--d:' + (tl.ground + 500) + 'ms"/>' +
      pebbles + "</g>" +
      behind.map(function (p) { return crewSvg(p, "body"); }).join("") + "</g>" +
      letters +
      '<g data-crew-layer="1">' +
      behind.map(function (p) { return crewSvg(p, "front"); }).join("") +
      front.map(function (p) { return crewSvg(p, "body"); }).join("") + "</g>" +
      hits + "</svg>";

    var doodles = "";
    for (var d = 0; d < DOODLE_COUNT; d++) {
      var kind = DOODLE_KINDS[d % DOODLE_KINDS.length];
      var size = 22 + hash(d * 4.7) * 14;
      doodles += '<div class="dcf-doodle" data-doodle="' + d + '" style="width:' + size.toFixed(1) + "px;height:" +
        size.toFixed(1) + "px;margin-left:" + (-size / 2).toFixed(1) + "px;margin-top:" + (-size / 2).toFixed(1) + 'px">' +
        '<span class="dcf-doodle-in" style="--d:' + (tl.doodles + d * 70) + 'ms">' +
        '<svg viewBox="-16 -16 32 32" width="' + size.toFixed(1) + '" height="' + size.toFixed(1) + '">' +
        DOODLE_ART[kind] + "</svg></span></div>";
    }

    var tagline = words.map(function (w, i) {
      return '<span class="dcf-word" style="--d:' + tl.word(i) + 'ms">' + esc(w) + " </span>";
    }).join("");
    var actions = ACTIONS.map(function (a, i) {
      return '<a class="dcf-btn dcf-pop ' + (a.variant === "outline" ? "is-outline" : "is-solid") +
        '" style="--d:' + tl.action(i) + 'ms" href="' + esc(a.href) + '"' +
        (a.external ? ' target="_blank" rel="noopener"' : "") + ">" +
        '<svg class="dcf-icon" viewBox="-16 -16 32 32" width="18" height="18" aria-hidden="true">' +
        DOODLE_ART[a.icon] + "</svg><span>" + esc(a.label) + "</span></a>";
    }).join("");

    root.className = "dcf";
    root.setAttribute("data-play", play || reduced ? "1" : "0");
    root.setAttribute("data-interactive", "1");
    root.innerHTML =
      '<div class="dcf-world"><div class="dcf-stage">' +
      '<h2 class="dcf-sr">Petalnodes</h2>' + svg +
      '<div class="dcf-bubbles" aria-live="polite"></div></div>' +
      '<div class="dcf-doodles" aria-hidden="true">' + doodles + "</div>" +
      '<div class="dcf-cta"><p class="dcf-tagline">' + tagline + "</p>" +
      '<div class="dcf-actions">' + actions + "</div></div></div>";

    svgEl = root.querySelector(".dcf-svg");
    worldEl = root.querySelector(".dcf-world");
    crewLayers = Array.prototype.slice.call(root.querySelectorAll("[data-crew-layer]"));
    doodleEls = Array.prototype.slice.call(root.querySelectorAll("[data-doodle]"));
    eyeRefs = placed.map(function (p) {
      return p.art.eyes.map(function (eye, e) {
        return {
          blink: root.querySelector('[data-eye="' + p.i + "-" + e + '"]'),
          pupil: root.querySelector('[data-pupil="' + p.i + "-" + e + '"]')
        };
      });
    });
    sim.gaze = [];
    sizeWorld(true);
    wireHits();
  }

  function sizeWorld(reset) {
    if (!worldEl) return;
    var r = worldEl.getBoundingClientRect();
    var ow = sim.w, oh = sim.h;
    sim.w = r.width; sim.h = r.height;
    if (reset || sim.floaters.length !== DOODLE_COUNT || !ow) {
      sim.floaters = [];
      for (var k = 0; k < DOODLE_COUNT; k++) {
        sim.floaters.push({
          x: (0.04 + 0.92 * ((k + hash(k * 9.1) * 0.8) / Math.max(1, DOODLE_COUNT))) * r.width,
          y: (0.02 + hash(k * 3.3) * 0.56) * r.height,
          vx: 0, vy: 0, rot: (hash(k * 1.7) - 0.5) * 50,
          vr: (hash(k * 6.1) - 0.5) * 30, fall: 9 + hash(k * 2.9) * 16,
          phase: hash(k * 8.3) * Math.PI * 2, pop: 0
        });
      }
    } else if (ow && oh) {
      sim.floaters.forEach(function (f) { f.x *= r.width / ow; f.y *= r.height / oh; });
    }
    paintDoodles();
  }

  function paintDoodles() {
    var k = clamp(sim.w / 1100, 0.5, 1);
    for (var i = 0; i < sim.floaters.length; i++) {
      var el = doodleEls[i], f = sim.floaters[i];
      if (!el || !f) continue;
      var sc = k, op = 1;
      if (f.pop > 0) {
        var age = 1.4 - f.pop;
        sc = k * (1 + Math.min(1, age / 0.3) * 0.7);
        op = Math.max(0, 1 - age / 0.3);
      }
      el.style.transform = "translate3d(" + f.x.toFixed(1) + "px," + f.y.toFixed(1) + "px,0) rotate(" +
        f.rot.toFixed(1) + "deg) scale(" + sc.toFixed(3) + ")";
      el.style.opacity = String(op);
    }
  }

  function poke(c) {
    var p = placed[c];
    if (!p) return;
    var bubbles = root.querySelector(".dcf-bubbles");
    if (bubbles) {
      var left = ((p.x - view.x) / view.w * 100).toFixed(3) + "%";
      var top = ((p.y + p.art.box.t * p.scale - 6 - view.y) / view.h * 100).toFixed(3) + "%";
      bubbles.innerHTML = '<div class="dcf-bubble' + (p.x > view.x + view.w * 0.72 ? " is-left" : p.x < view.x + view.w * 0.18 ? " is-right" : "") +
        '" style="left:' + left + ";top:" + top + '">' + esc(p.m.says) + "</div>";
    }
    root.querySelectorAll("[data-hopper]").forEach(function (h) { h.classList.remove("is-hop"); });
    requestAnimationFrame(function () {
      root.querySelectorAll('[data-hopper="' + c + '"]').forEach(function (h) { h.classList.add("is-hop"); });
    });
    window.clearTimeout(talkTimer);
    talkTimer = window.setTimeout(function () {
      if (bubbles) bubbles.innerHTML = "";
      root.querySelectorAll("[data-hopper]").forEach(function (h) { h.classList.remove("is-hop"); });
    }, 4600);
  }

  function wireHits() {
    root.querySelectorAll("[data-poke]").forEach(function (el) {
      el.addEventListener("click", function () { poke(Number(el.getAttribute("data-poke"))); });
      el.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); poke(Number(el.getAttribute("data-poke"))); }
      });
    });
    doodleEls.forEach(function (el, k) {
      el.addEventListener("pointerdown", function () {
        var f = sim.floaters[k];
        if (f && f.pop <= 0) { f.pop = 1.4; paintDoodles(); }
      });
    });
  }

  footer.addEventListener("pointermove", function (e) {
    sim.px = e.clientX; sim.py = e.clientY; sim.inside = true;
  });
  footer.addEventListener("pointerdown", function (e) {
    sim.px = e.clientX; sim.py = e.clientY; sim.inside = true;
  });
  footer.addEventListener("pointerleave", function () { sim.inside = false; });

  /* ---- living loop: runs only while the footer is on screen ---- */
  var raf = 0, last = 0, boilAt = 0, boil = 0;
  function rand() { sim.seed = (sim.seed * 16807) % 2147483647; return sim.seed / 2147483647; }
  function svgPoint(cx, cy) {
    if (!svgEl) return null;
    var m = svgEl.getScreenCTM();
    if (!m) return null;
    var inv = m.inverse();
    return { x: inv.a * cx + inv.c * cy + inv.e, y: inv.b * cx + inv.d * cy + inv.f };
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!visible || document.hidden) { last = now; return; }
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    var t = now / 1000;
    var target = null; /* cursor effects off: eyes never follow the pointer */

    for (var c = 0; c < placed.length; c++) {
      var p = placed[c];
      var g = sim.gaze[c] || (sim.gaze[c] = { x: 0, y: 0, tx: 0, ty: 0, next: 0, blinkAt: t + 1 + hash(c * 3.7) * 3, blink: 0, off: [] });
      if (!target && t > g.next) {
        var other = placed[(c + 1 + Math.floor(rand() * Math.max(1, placed.length - 1))) % placed.length];
        if (other && rand() < 0.45) { g.tx = other.x; g.ty = other.y - 60 * other.scale; }
        else { g.tx = p.x + (rand() - 0.5) * 900; g.ty = p.y - 80 * p.scale + (rand() - 0.5) * 500; }
        g.next = t + 1.4 + rand() * 2.6;
      }
      if (t > g.blinkAt) { g.blink = 0.16; g.blinkAt = t + 2.2 + rand() * 4; }
      g.blink = Math.max(0, g.blink - dt);
      var lid = g.blink > 0 ? 0.12 + Math.abs(g.blink - 0.08) / 0.08 * 0.88 : 1;
      for (var e = 0; e < p.art.eyes.length; e++) {
        var eye = p.art.eyes[e];
        var ex = p.x + eye.x * p.scale * p.flip, ey = p.y + eye.y * p.scale;
        var o = lookAt(ex, ey, target ? target.x : g.tx, target ? target.y : g.ty, eye.max, 220);
        var ref = eyeRefs[c] && eyeRefs[c][e];
        if (!ref) continue;
        var prev = g.off[e] || { x: 0, y: 0 };
        var ease = Math.min(1, dt * (target ? 14 : 6));
        var nx = prev.x + (o.x * p.flip - prev.x) * ease;
        var ny = prev.y + (o.y - prev.y) * ease;
        g.off[e] = { x: nx, y: ny };
        if (ref.pupil) ref.pupil.setAttribute("transform", "translate(" + nx.toFixed(2) + " " + ny.toFixed(2) + ")");
        if (ref.blink) ref.blink.setAttribute("transform",
          "translate(0 " + (eye.y * (1 - lid)).toFixed(2) + ") scale(1 " + lid.toFixed(3) + ")");
      }
    }

    if (worldEl && sim.floaters.length) {
      var started = play && startAt ? now - startAt > tl.doodles : false;
      if (started) {
        var r = worldEl.getBoundingClientRect();
        var px = NaN;
        var py = NaN;
        sim.floaters.forEach(function (f) { stepFloater(f, dt, t, sim.w, sim.h, px, py, 110, rand); });
        paintDoodles();
      }
    }

    if (now - boilAt > 125) {
      boilAt = now;
      boil = (boil + 1) % 3;
      var fv = "url(#" + UID + "-boil" + boil + ")";
      crewLayers.forEach(function (el) { el.setAttribute("filter", fv); });
    }
  }
  function startLoop() {
    if (reduced || raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function stopLoop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  build();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { build(); });
  }
  if (typeof ResizeObserver !== "undefined" && worldEl) {
    new ResizeObserver(function () { sizeWorld(false); }).observe(worldEl);
  }

  if (typeof IntersectionObserver === "undefined") {
    visible = true; play = true; startAt = performance.now();
    root.setAttribute("data-play", "1");
    startLoop();
  } else {
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        visible = en.isIntersecting;
        if (en.isIntersecting && en.intersectionRatio > 0.12 && !play) {
          play = true; startAt = performance.now();
          root.setAttribute("data-play", "1");
        }
        if (visible) startLoop(); else stopLoop();
      });
    }, { threshold: [0, 0.12, 0.3] }).observe(root);
  }
})();
