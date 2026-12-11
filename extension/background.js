const SUPABASE_URL = "https://mnlgvkveshkylvyhktel.supabase.co";
const SUPABASE_KEY = "sb_publishable_Edndw1u91Fye5eNhiTNheQ_NIXG3yzN";
const DEFAULTS = {
  coins: 5, strays: 0, focus: null, visible: true, pos: null, cloud: "Saved on this device",
  distracting: ["youtube.com", "instagram.com", "tiktok.com", "x.com", "twitter.com", "reddit.com", "facebook.com", "netflix.com", "twitch.tv"],
};

chrome.runtime.onInstalled.addListener(async () => {
  const current = await chrome.storage.local.get(null);
  await chrome.storage.local.set({ ...DEFAULTS, ...current });
  // Manifest content scripts only reach pages loaded after install, so seat the King in tabs that are already open.
  const tabs = await chrome.tabs.query({ url: ["http://*/*", "https://*/*", "file:///*"] });
  await Promise.all(tabs.map(tab => chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] }).catch(() => {})));
});

async function session() {
  const { auth } = await chrome.storage.local.get("auth");
  const now = Date.now() / 1000;
  if (auth && auth.expires_at - 60 > now) return auth;
  const refreshing = auth?.refresh_token;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/${refreshing ? "token?grant_type=refresh_token" : "signup"}`, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(refreshing ? { refresh_token: auth.refresh_token } : {}),
  });
  if (!res.ok) {
    if (refreshing) { await chrome.storage.local.remove("auth"); return session(); }
    throw new Error(`auth ${res.status}`);
  }
  const body = await res.json();
  const next = { access_token: body.access_token, refresh_token: body.refresh_token, expires_at: body.expires_at ?? now + body.expires_in, user_id: body.user.id };
  await chrome.storage.local.set({ auth: next });
  return next;
}

async function upsert(table, row) {
  const auth = await session();
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_KEY, Authorization: `Bearer ${auth.access_token}`,
      "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({ ...row, [table === "profiles" ? "id" : "user_id"]: auth.user_id }),
  });
  if (!res.ok) throw new Error(`${table} ${res.status} ${await res.text()}`);
}

let queue = Promise.resolve();
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type !== "save") return;
  queue = queue.then(async () => {
    try {
      for (const [table, row] of msg.rows) await upsert(table, row);
      await chrome.storage.local.set({ cloud: "Saved to Supabase" });
      reply({ ok: true });
    } catch (error) {
      console.warn("King Cat save failed", error);
      await chrome.storage.local.set({ cloud: "Saved on this device" });
      reply({ ok: false });
    }
  });
  return true;
});
