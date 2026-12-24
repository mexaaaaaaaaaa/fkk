// Petalnodes Bot — public landing page with a private admin control panel.
// Visitors only ever see the public view. The control panel appears after an
// admin signs in with the bot API address and dashboard token.
const DEFAULT_API_URL = "http://us1.rackyard.cloud:1189";

const COMMAND_CATEGORIES = [
  ["Plans and Panels", "!announce !update !panel !setplan !comingsoon !setup all !embed !say"],
  ["Moderation", "!ban !kick !timeout !warn !warnings !purge !lock !unlock !slowmode !nick !massrole !case !staffnote !notes !appeal !tempban !softban"],
  ["Security", "!antinuke !raidmode !panic !automod !filter !captcha !altconfig !scamfilter"],
  ["Welcome and Roles", "!autorole !rr !rolespanel !temprole !welcomedm !tempvoice"],
  ["Tickets and Support", "!ticketadd !ticketclaim !ticketclose !transcript !faq !ask"],
  ["Leveling and Economy", "!rank !leveltop !balance !daily !weekly !work !pay !shop !inventory !baltop"],
  ["Giveaways and Fun", "!gstart !gend !greroll !poll !confess !suggest !counting !starboard !birthday"],
  ["Utility", "!userinfo !serverinfo !avatar !ping !remind !analytics !social !scheduleannounce !cc !serverbackup !help"],
  ["Music", "!play !skip !queue !nowplaying !volume !loop !shuffle !leave"],
  ["Owner", "!wipeall !testwelcome !backupdb !serverrestore !np"],
];

const FEATURES = [
  ["Moderation", "Ban, kick, timeout, warnings, a case system, staff notes, appeals, mass roles, purge, channel locks and slowmode."],
  ["Automod", "Bad-word filtering, anti-link and anti-invite protection, caps and mention-spam detection, and scam protection."],
  ["Anti-Nuke Security", "Detection of mass channel and role deletions and mass bans, a trusted whitelist, raid mode, panic lock and anti-alt checks."],
  ["Verification", "Button or captcha verification with restrictions for unverified members and automatic role assignment."],
  ["Welcome", "Welcome images and direct messages, goodbye messages, boost notifications and join/leave logging."],
  ["Tickets", "Support, billing, sales and report tickets with claiming, transfers, ratings and HTML transcripts."],
  ["Leveling and Economy", "Message XP, ranks, level roles, coins, daily and weekly rewards, work, a shop and inventories."],
  ["Giveaways and Events", "Giveaways with rerolls, suggestion voting, polls, birthdays, a counting game and a starboard."],
  ["Plans and Panels", "Minecraft, free, VPS and bot hosting plan panels with banners and buttons, edited in place."],
  ["Custom Commands", "Create your own trigger commands with !cc, schedule announcements and follow social feeds."],
  ["Backup and Recovery", "Server structure backup and restore, plus database backups."],
  ["Live Statistics", "Real community statistics on this page whenever the bot is online."],
];

function renderCards() {
  const cmdGrid = document.getElementById("cmdGrid");
  COMMAND_CATEGORIES.forEach(([title, cmds]) => {
    const div = document.createElement("div");
    div.className = "cmd-card";
    div.innerHTML = "<h4></h4><p></p>";
    div.querySelector("h4").textContent = title;
    div.querySelector("p").textContent = cmds;
    cmdGrid.appendChild(div);
  });
  const featureGrid = document.getElementById("featureGrid");
  FEATURES.forEach(([title, desc]) => {
    const div = document.createElement("div");
    div.className = "feature-card";
    div.innerHTML = "<h4></h4><p></p>";
    div.querySelector("h4").textContent = title;
    div.querySelector("p").textContent = desc;
    featureGrid.appendChild(div);
  });
}

// ---- Public live statistics (no token, read-only) -------------------------
const STAT_FIELDS = {
  statMembers: "members", statChannels: "channels", statRoles: "roles",
  statCommands: "commands", statTickets: "open_tickets", statBoost: "boost_level",
};

async function loadPublicStats() {
  const status = document.getElementById("apiStatus");
  try {
    const res = await fetch(DEFAULT_API_URL + "/api/stats");
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    Object.entries(STAT_FIELDS).forEach(([id, key]) => {
      document.getElementById(id).textContent =
        data[key] === null || data[key] === undefined ? "—" : data[key];
    });
    status.textContent = data.online
      ? "The bot is online in " + (data.guild || "our Discord server") + "."
      : "The bot is starting up. Statistics will appear shortly.";
    status.className = "status " + (data.online ? "online" : "offline");
  } catch (err) {
    status.textContent = "Live statistics are currently unavailable.";
    status.className = "status offline";
  }
}

// ---- Admin view ------------------------------------------------------------
const publicView = document.getElementById("publicView");
const adminView = document.getElementById("adminView");
const loginCard = document.getElementById("loginCard");
const controlPanel = document.getElementById("controlPanel");

function apiBase() {
  return document.getElementById("apiUrl").value.trim().replace(/\/+$/, "");
}
function apiToken() {
  return document.getElementById("apiToken").value.trim();
}
function apiHeaders() {
  const h = { "Content-Type": "application/json" };
  if (apiToken()) h["X-Dashboard-Token"] = apiToken();
  return h;
}
function controlMsg(text, isError) {
  const el = document.getElementById("controlStatus");
  el.textContent = text;
  el.className = "status " + (isError ? "error" : "online");
}

document.getElementById("adminBtn").addEventListener("click", () => {
  const showingAdmin = !adminView.hidden;
  adminView.hidden = showingAdmin;
  publicView.hidden = !showingAdmin;
  document.getElementById("adminBtn").textContent = showingAdmin ? "Admin" : "Home";
  window.scrollTo(0, 0);
});

document.getElementById("logoutBtn").addEventListener("click", () => {
  localStorage.removeItem("petalApiToken");
  document.getElementById("apiToken").value = "";
  controlPanel.hidden = true;
  loginCard.hidden = false;
  adminView.hidden = true;
  publicView.hidden = false;
  document.getElementById("adminBtn").textContent = "Admin";
  controlMsg("Signed out.");
  window.scrollTo(0, 0);
});

async function apiPost(path, body) {
  const res = await fetch(apiBase() + path, {
    method: "POST", headers: apiHeaders(), body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
  return data;
}

function fillConfig(cfg) {
  document.getElementById("welcomeText").value = cfg.welcome_text || "";
  document.getElementById("antinukeEnabled").checked = !!cfg.antinuke.enabled;
  document.getElementById("antinukeLimit").value = cfg.antinuke.limit;
  document.getElementById("automodEnabled").checked = !!cfg.automod.enabled;
  document.getElementById("automodLink").checked = !!cfg.automod.antilink;
  document.getElementById("badwords").value = (cfg.automod.badwords || []).join("\n");
  document.getElementById("captchaEnabled").checked = !!cfg.captcha;
  document.getElementById("raidmodeEnabled").checked = !!cfg.raidmode;
  const sel = document.getElementById("panelChannel");
  sel.innerHTML = "";
  (cfg.channels || []).forEach((c) => {
    const o = document.createElement("option");
    o.value = c.id; o.textContent = "#" + c.name;
    sel.appendChild(o);
  });
  const editor = document.getElementById("plansEditor");
  editor.innerHTML = "";
  (cfg.plans || []).forEach((plan) => {
    const div = document.createElement("div");
    div.className = "plan-edit";
    div.innerHTML = "<strong></strong>" +
      '<input class="p-title" placeholder="Title">' +
      '<textarea class="p-desc" rows="5" placeholder="Description"></textarea>' +
      '<input class="p-price" placeholder="Price">' +
      '<button type="button">Save Plan</button>';
    div.querySelector("strong").textContent = plan.channel_key;
    div.querySelector(".p-title").value = plan.title || "";
    div.querySelector(".p-desc").value = plan.description || "";
    div.querySelector(".p-price").value = plan.price || "";
    div.querySelector("button").addEventListener("click", async () => {
      try {
        await apiPost("/api/plans", {
          key: plan.channel_key,
          title: div.querySelector(".p-title").value,
          description: div.querySelector(".p-desc").value,
          price: div.querySelector(".p-price").value,
        });
        controlMsg("Plan " + plan.channel_key + " saved and its panel refreshed.");
      } catch (err) { controlMsg("Error: " + err.message, true); }
    });
    editor.appendChild(div);
  });
}

async function connectAdmin() {
  if (!apiBase()) { controlMsg("Enter the bot API address.", true); return; }
  if (!apiToken()) { controlMsg("Enter your dashboard token.", true); return; }
  controlMsg("Connecting...");
  try {
    const res = await fetch(apiBase() + "/api/config", { headers: apiHeaders() });
    const cfg = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(cfg.error || ("HTTP " + res.status));
    if (!cfg.write_enabled) {
      throw new Error("DASHBOARD_TOKEN is not set in the bot .env file, so saving is disabled.");
    }
    localStorage.setItem("petalApiUrl", apiBase());
    localStorage.setItem("petalApiToken", apiToken());
    fillConfig(cfg);
    loginCard.hidden = true;
    controlPanel.hidden = false;
    controlMsg("Connected to " + (cfg.guild || "the bot") + ".");
  } catch (err) {
    controlPanel.hidden = true;
    loginCard.hidden = false;
    controlMsg("Could not connect: " + err.message, true);
  }
}
document.getElementById("connectBtn").addEventListener("click", connectAdmin);
document.getElementById("apiToken").addEventListener("keydown", (e) => {
  if (e.key === "Enter") connectAdmin();
});

const CONTROL_ACTIONS = {
  welcome: () => apiPost("/api/config/welcome",
    { text: document.getElementById("welcomeText").value }),
  antinuke: () => apiPost("/api/config/antinuke", {
    enabled: document.getElementById("antinukeEnabled").checked,
    limit: Number(document.getElementById("antinukeLimit").value) || 3 }),
  automod: () => apiPost("/api/config/automod", {
    enabled: document.getElementById("automodEnabled").checked,
    antilink: document.getElementById("automodLink").checked,
    antiinvite: document.getElementById("automodLink").checked,
    badwords: document.getElementById("badwords").value.split("\n") }),
  captcha: () => apiPost("/api/config/captcha",
    { enabled: document.getElementById("captchaEnabled").checked }),
  raidmode: () => apiPost("/api/config/raidmode",
    { enabled: document.getElementById("raidmodeEnabled").checked }),
  announce: () => apiPost("/api/announce", {
    channel: document.getElementById("announceChannel").value,
    title: document.getElementById("announceTitle").value,
    message: document.getElementById("announceMessage").value }),
  panel: () => apiPost("/api/panel", {
    channel_id: document.getElementById("panelChannel").value,
    title: document.getElementById("panelTitle").value,
    description: document.getElementById("panelDesc").value }),
  setup: () => apiPost("/api/setup", {}),
};
document.querySelectorAll("[data-action]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    try {
      await CONTROL_ACTIONS[btn.dataset.action]();
      controlMsg(btn.textContent + " — done.");
    } catch (err) { controlMsg("Error: " + err.message, true); }
  });
});

// Restore a saved admin session into the (hidden) login form only. The public
// view never shows the token or any control.
const savedUrl = localStorage.getItem("petalApiUrl");
if (savedUrl) document.getElementById("apiUrl").value = savedUrl;
const savedToken = localStorage.getItem("petalApiToken");
if (savedToken) document.getElementById("apiToken").value = savedToken;

renderCards();
loadPublicStats();
