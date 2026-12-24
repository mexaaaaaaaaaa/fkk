// Petalnodes Bot Dashboard — live stats bot API se, warna saaf offline state.
const COMMAND_CATEGORIES = [
  ["Plans & Panels", "!announce !update !panel !setplan !comingsoon !setup all !embed !say"],
  ["Moderation", "!ban !kick !timeout !warn !warnings !purge !lock !unlock !slowmode !nick !massrole !case !staffnote !notes !appeal !tempban !softban"],
  ["Security", "!antinuke !raidmode !panic !automod !filter !captcha !altconfig !scamfilter"],
  ["Welcome & Roles", "!autorole !rr !rolespanel !temprole !welcomedm !tempvoice"],
  ["Tickets & Support", "!ticketadd !ticketclaim !ticketclose !transcript !faq !ask"],
  ["Leveling & Economy", "!rank !leveltop !balance !daily !weekly !work !pay !shop !inventory !baltop"],
  ["Giveaway & Fun", "!gstart !gend !greroll !poll !confess !suggest !counting !starboard !birthday"],
  ["Utility", "!userinfo !serverinfo !avatar !ping !remind !analytics !social !scheduleannounce !cc !serverbackup !help"],
  ["Music", "!play !skip !queue !nowplaying !volume !loop !shuffle !leave"],
  ["Owner", "!wipeall !testwelcome !backupdb !serverrestore !np"],
];

const FEATURES = [
  ["Moderation", "Ban, kick, timeout, warn, case system, staff notes, appeals, mass role, purge, lock, slowmode."],
  ["Automod", "Bad words, anti-link, anti-invite, caps aur mention-spam filter, scam protection."],
  ["Anti-Nuke Security", "Mass channel/role delete aur ban detection, whitelist, raidmode, panic lock, anti-alt."],
  ["Verification", "Button verify ya captcha verify, unverified restrictions, auto roles."],
  ["Welcome", "Welcome image, DM, goodbye, boost notifications, join/leave logs."],
  ["Tickets", "Support, billing, sales, report tickets — claim, transfer, ratings, HTML transcript."],
  ["Leveling & Economy", "Message XP, rank, level roles, coins, daily/weekly/work, shop, inventory."],
  ["Giveaways & Events", "Giveaways with reroll, suggestions voting, polls, birthdays, counting, starboard."],
  ["Plans & Panels", "Minecraft, Free, VPS, Bot plans auto panels — banner, buttons, edit-in-place."],
  ["Custom Commands", "!cc se apne trigger commands, scheduled announcements, social feed notify."],
  ["Backup", "Server structure backup aur restore, database backup."],
  ["Dashboard API", "Bot ka HTTP API — /api/stats aur /api/plans, isi page par live stats."],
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

const STAT_FIELDS = {
  statMembers: "members", statChannels: "channels", statRoles: "roles",
  statCommands: "commands", statTickets: "open_tickets", statBoost: "boost_level",
};

function setOffline(message, isError) {
  const status = document.getElementById("apiStatus");
  status.textContent = message;
  status.className = "status " + (isError ? "error" : "offline");
  Object.keys(STAT_FIELDS).forEach((id) => {
    document.getElementById(id).textContent = "—";
  });
}

async function connectBot() {
  const urlInput = document.getElementById("apiUrl");
  const tokenInput = document.getElementById("apiToken");
  const base = urlInput.value.trim().replace(/\/+$/, "");
  if (!base) {
    setOffline("Pehle bot API URL daalo, jaise http://your-vps-ip:8080", true);
    return;
  }
  localStorage.setItem("petalApiUrl", base);
  const status = document.getElementById("apiStatus");
  status.textContent = "Connect ho raha hai...";
  status.className = "status offline";
  try {
    const headers = {};
    if (tokenInput.value.trim()) headers["X-Dashboard-Token"] = tokenInput.value.trim();
    const res = await fetch(base + "/api/stats", { headers });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    Object.entries(STAT_FIELDS).forEach(([id, key]) => {
      document.getElementById(id).textContent =
        data[key] === null || data[key] === undefined ? "—" : data[key];
    });
    status.textContent = "Connected — " + (data.guild || "bot") +
      (data.online ? " online hai." : " abhi ready nahi hai.");
    status.className = "status online";
  } catch (err) {
    setOffline("Bot API se connect nahi ho paya (" + err.message +
      "). Bot chal raha hai aur port open hai, check karo.", true);
  }
}

document.getElementById("connectBtn").addEventListener("click", connectBot);
renderCards();
const saved = localStorage.getItem("petalApiUrl");
if (saved) {
  document.getElementById("apiUrl").value = saved;
  connectBot();
}

// ---- Control panel -------------------------------------------------------
function apiBase() {
  return document.getElementById("apiUrl").value.trim().replace(/\/+$/, "");
}
function apiHeaders() {
  const t = document.getElementById("apiToken").value.trim();
  const h = { "Content-Type": "application/json" };
  if (t) h["X-Dashboard-Token"] = t;
  return h;
}
function controlMsg(text, isError) {
  const el = document.getElementById("controlStatus");
  el.textContent = text;
  el.className = "status " + (isError ? "error" : "online");
}
async function apiPost(path, body) {
  const base = apiBase();
  if (!base) throw new Error("Pehle bot API URL daalo");
  const res = await fetch(base + path, {
    method: "POST", headers: apiHeaders(), body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
  return data;
}
async function loadConfig() {
  const base = apiBase();
  if (!base) return;
  try {
    const res = await fetch(base + "/api/config", { headers: apiHeaders() });
    const cfg = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(cfg.error || ("HTTP " + res.status));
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
        "<button>Save Plan</button>";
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
          controlMsg("Plan " + plan.channel_key + " save ho gaya, panel refresh ho gaya.");
        } catch (err) { controlMsg("Error: " + err.message, true); }
      });
      editor.appendChild(div);
    });
    controlMsg("Config load ho gaya — " + (cfg.guild || "guild") +
      (cfg.write_enabled ? "" : " (bot me DASHBOARD_TOKEN set nahi, save band hai)"));
  } catch (err) {
    controlMsg("Config load nahi hua: " + err.message, true);
  }
}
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
      controlMsg(btn.textContent + " — ho gaya.");
    } catch (err) { controlMsg("Error: " + err.message, true); }
  });
});
document.getElementById("connectBtn").addEventListener("click", () => {
  localStorage.setItem("petalApiToken", document.getElementById("apiToken").value.trim());
  setTimeout(loadConfig, 300);
});
const savedToken = localStorage.getItem("petalApiToken");
if (savedToken) document.getElementById("apiToken").value = savedToken;
if (apiBase()) setTimeout(loadConfig, 500);
