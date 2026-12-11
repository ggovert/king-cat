import { STARTING_GOLD } from "./game.mjs";

const STORAGE_KEY = "kingcat.v1";
const defaults = { coins: STARTING_GOLD, buildings: [], sessions: [], distractions: [], pending: {} };
const LOCAL_STATUS = "Saved on this device";

export function createStorage(onChange) {
  let cached;
  try { cached = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch {}
  const data = { ...structuredClone(defaults), ...cached };
  let client, userId, timer, inFlight;
  let supportsFocusSeconds = true;
  const config = window.KC_CONFIG;
  let status = LOCAL_STATUS;
  const persist = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch {}
    onChange(status);
  };
  const replace = (rows, row, key = "id") => [row, ...rows.filter(item => item[key] !== row[key])];
  const enqueue = (table, key, row) => {
    data.pending[`${table}:${key}`] = { table, row };
    persist();
    clearTimeout(timer);
    timer = setTimeout(flush, 300);
  };

  function flush() {
    if (userId) return inFlight ??= flushQueue().finally(() => { inFlight = null; });
  }

  async function flushQueue() {
    try {
      while (Object.keys(data.pending).length) {
        const [key, op] = Object.entries(data.pending)[0];
        const row = { ...op.row, [op.table === "profiles" ? "id" : "user_id"]: userId };
        const write = () => client.from(op.table).upsert(row, {
          onConflict: op.table === "buildings" ? "user_id,kind" : "id",
          ignoreDuplicates: op.table === "buildings",
        });
        if (!supportsFocusSeconds && op.table === "sessions") delete row.focused_seconds;
        let { error } = await write();
        if (op.table === "sessions" && error?.code === "PGRST204" && error.message.includes("focused_seconds")) {
          supportsFocusSeconds = false;
          delete row.focused_seconds;
          ({ error } = await write());
        }
        if (error) throw error;
        if (data.pending[key] === op) delete data.pending[key];
        status = "Saved to Supabase";
        persist();
      }
    } catch {
      status = LOCAL_STATUS;
      persist();
    }
  }

  async function connect() {
    if (!config?.url || !config?.anonKey) return;
    try {
      client = window.supabase.createClient(config.url, config.anonKey);
      const existing = await client.auth.getSession();
      if (existing.error) throw existing.error;
      const auth = existing.data.session ? existing : await client.auth.signInAnonymously();
      if (auth.error || !auth.data.session) throw auth.error ?? new Error("Missing session");
      const owner = auth.data.session.user.id;
      const [profile, sessions, distractions, buildings] = await Promise.all([
        client.from("profiles").select("coins").eq("id", owner).maybeSingle(),
        client.from("sessions").select("*").eq("user_id", owner).order("started_at", { ascending: false }),
        client.from("distractions").select("*").eq("user_id", owner).order("left_at", { ascending: false }),
        client.from("buildings").select("kind").eq("user_id", owner),
      ]);
      if ([profile, sessions, distractions, buildings].some(result => result.error)) throw new Error("Could not load cloud records");
      if (profile.data && !data.pending["profiles:balance"]) data.coins = profile.data.coins;
      for (const row of [...sessions.data].reverse()) {
        if (data.pending[`sessions:${row.id}`]) continue;
        const local = data.sessions.find(item => item.id === row.id);
        const keepLocal = row.focused_seconds == null && local?.focused_seconds != null && row.focused_minutes === local.focused_minutes;
        data.sessions = replace(data.sessions, keepLocal ? { ...row, focused_seconds: local.focused_seconds } : row);
      }
      for (const row of [...distractions.data].reverse()) if (!data.pending[`distractions:${row.id}`]) data.distractions = replace(data.distractions, row);
      data.buildings = [...new Set([...data.buildings, ...buildings.data.map(row => row.kind)])];
      userId = owner;
      status = "Saved to Supabase";
      if (!profile.data && !data.pending["profiles:balance"]) enqueue("profiles", "balance", { coins: data.coins });
      persist();
      await flush();
    } catch {
      status = LOCAL_STATUS;
      persist();
    }
  }

  window.addEventListener("online", () => userId ? flush() : connect());
  return {
    data, get status() { return status; }, connect, flush,
    wallet(coins, buildings) {
      const previous = data.buildings;
      data.coins = coins;
      data.buildings = [...buildings];
      enqueue("profiles", "balance", { coins });
      for (const kind of data.buildings) if (!previous.includes(kind)) enqueue("buildings", kind, { kind });
    },
    session(row) {
      data.sessions = replace(data.sessions, row);
      enqueue("sessions", row.id, row);
    },
    distraction(row) {
      data.distractions = replace(data.distractions, row);
      enqueue("distractions", row.id, row);
    },
  };
}
