export const GLANCE = 10_000;
export const SPAWN_INTERVAL = 3_000;
export const MAX_STRAYS = 20;
export const MINUTE = 60_000;
export const STARTING_GOLD = 5;
export const THINKING = "I was just thinking, I swear";
const MAX_PARDONS = 2;
const EARLY_GOLD_INTERVAL = 10_000;
export const APPS = ["Google Docs", "ChatGPT", "Notion", "Instagram", "YouTube", "TikTok", "Messages"];
export const REASONS = ["Instagram", "YouTube", "TikTok", "Messages", "Work stuff", "Other"];
export const BUILDINGS = [
  { name: "Tent", cost: 1, art: "M3 20 12 4l9 16H3Zm6 0 3-7 3 7M12 4V1" },
  { name: "Cottage", cost: 8, art: "M3 11 12 4l9 7M5 10v11h14V10m-9 11v-6h4v6M16 6V3h3v6" },
  { name: "Manor", cost: 20, art: "M2 12 12 3l10 9M4 11v10h16V11m-10 10v-6h4v6M7 13v3m10-3v3m-5-8v3" },
  { name: "Palace", cost: 40, art: "M2 21V10l4-4 4 4v11m4 0V10l4-4 4 4v11H2m8-7h4M6 13v3m12-3v3M6 6V3m12 3V3" },
  { name: "Castle", cost: 80, art: "M2 21V7h3v3h3V7h3v14m2 0V7h3v3h3V7h3v14H2m9-7h2m-7 0v2m12-2v2M11 7V2h5l-1 2h-4" },
];

export function tallyBreaks(rows) {
  const sessions = new Map();
  const apps = new Map();
  for (const { session_id, app_label, counted } of rows) {
    const totals = sessions.get(session_id) ?? { breaks: 0, distractions: 0 };
    totals.breaks++;
    if (counted) {
      totals.distractions++;
      if (app_label !== THINKING) apps.set(app_label, (apps.get(app_label) ?? 0) + 1);
    }
    sessions.set(session_id, totals);
  }
  return { sessions, apps };
}

export function focusedSeconds(row) {
  return row.focused_seconds ?? row.focused_minutes * 60;
}

export function formatFocus(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return [mins ? `${mins}m` : "", secs || !mins ? `${secs}s` : ""].filter(Boolean).join(" ");
}

export function focusByDay(rows) {
  const days = new Map();
  for (const row of rows) {
    const day = new Date(row.started_at).toLocaleDateString(undefined, { day: "numeric", month: "short" });
    days.set(day, (days.get(day) ?? 0) + focusedSeconds(row));
  }
  return days;
}

export class FocusGame {
  constructor(coins = STARTING_GOLD, unlocked = []) {
    this.coins = coins;
    this.unlocked = new Set(unlocked);
    this.strays = [];
    this.sequence = 0;
  }

  start({ id, task, allowedApps, minutes }, now) {
    this.advanceBank(now);
    this.away = null;
    this.pending = null;
    this.closing = false;
    this.bankPausedAt = null;
    this.at = now;
    this.session = {
      id, task, allowed_apps: allowedApps, planned_minutes: minutes, started_at: new Date(now).toISOString(),
      focusMs: 0, streakMs: 0, coins_earned: 0, coins_lost: 0, pleas: 0,
      initialBuildings: [...this.unlocked],
    };
  }

  advanceBank(now) {
    for (const stray of this.strays) {
      const through = Math.min(now, stray.departure, this.bankPausedAt ?? Infinity);
      const turns = Math.max(0, Math.floor((through - stray.chargedAt) / MINUTE));
      stray.chargedAt += turns * MINUTE;
      const lost = Math.min(this.coins, turns);
      this.coins -= lost;
      if (this.session) this.session.coins_lost += lost;
    }
    this.strays = this.strays.filter(stray => stray.departure > now);
  }

  focusThrough(now) {
    const session = this.session;
    const limit = session.planned_minutes * MINUTE;
    while (this.at < now && session.focusMs < limit) {
      const interval = session.focusMs < MINUTE ? EARLY_GOLD_INTERVAL : MINUTE;
      const untilCoin = interval - session.focusMs % interval;
      const untilRecovery = 5 * MINUTE - session.streakMs;
      const elapsed = Math.min(untilCoin, untilRecovery, limit - session.focusMs, now - this.at);
      this.at += elapsed;
      session.focusMs += elapsed;
      session.streakMs += elapsed;
      this.advanceBank(this.at);
      if (elapsed === untilCoin) {
        this.coins++;
        session.coins_earned++;
        for (const building of BUILDINGS) {
          if (this.coins >= building.cost) this.unlocked.add(building.name);
        }
      }
      if (elapsed === untilRecovery) {
        session.streakMs = 0;
        this.strays.find(stray => stray.departure === Infinity)?.leave(this.at);
      }
    }
  }

  tick(now) {
    if (!this.session) {
      this.advanceBank(now);
    } else if (this.away) {
      if (now - this.away.leftAt < GLANCE) return;
      while (this.away.nextSpawn <= now) {
        const at = this.away.nextSpawn;
        this.advanceBank(at);
        if (this.strays.length < MAX_STRAYS) {
          this.strays.push({
            id: ++this.sequence, bornAt: at, chargedAt: at, departure: Infinity,
            leave(now) { this.departure = Math.min(this.departure, now + 550); },
          });
          this.away.spawned++;
        }
        this.away.nextSpawn += SPAWN_INTERVAL;
      }
      this.advanceBank(now);
    } else if (this.pending || this.closing) {
      this.advanceBank(now);
    } else {
      this.focusThrough(now);
    }
  }

  leave(now) {
    if (!this.session || this.away || this.pending || this.closing || this.finished) return;
    this.tick(now);
    if (!this.finished) this.away = { leftAt: now, nextSpawn: now + GLANCE, firstSpawnId: this.sequence + 1, spawned: 0 };
  }

  return(now) {
    if (!this.away) return null;
    this.tick(now);
    const { leftAt, spawned, firstSpawnId } = this.away;
    this.away = null;
    if (now - leftAt < GLANCE) {
      this.tick(now);
      return null;
    }
    this.at = now;
    this.session.streakMs = 0;
    this.bankPausedAt = now;
    this.pending = { leftAt, returnedAt: now, spawned, firstSpawnId };
    return this.pending;
  }

  answer(reason, now) {
    if (!this.pending) return null;
    this.tick(now);
    const thinking = reason === THINKING;
    const forgiven = thinking ? this.pleasLeft > 0 : reason === "Work stuff" || this.session.allowed_apps.includes(reason);
    if (thinking && forgiven) this.session.pleas++;
    const { leftAt, returnedAt, spawned, firstSpawnId } = this.pending;
    if (forgiven) {
      this.strays.filter(stray => stray.id >= firstSpawnId).forEach((stray, i) => stray.leave(now + i * 360));
    }
    this.pending = null;
    this.closing = true;
    return {
      forgiven, thinking, spawned,
      row: {
        session_id: this.session.id, left_at: new Date(leftAt).toISOString(), returned_at: new Date(returnedAt).toISOString(),
        seconds_away: Math.floor((returnedAt - leftAt) / 1000), app_label: reason, counted: !forgiven,
      },
    };
  }

  resume(now) {
    this.tick(now);
    if (this.bankPausedAt != null) {
      for (const stray of this.strays) stray.chargedAt += now - this.bankPausedAt;
      this.bankPausedAt = null;
    }
    this.at = now;
    this.closing = false;
  }

  get finished() {
    return !!this.session && this.session.focusMs >= this.session.planned_minutes * MINUTE;
  }

  get pleasLeft() {
    return this.session ? MAX_PARDONS - this.session.pleas : 0;
  }

  record() {
    const { id, task, allowed_apps, planned_minutes, started_at, focusMs, coins_earned, coins_lost } = this.session;
    return { id, task, allowed_apps, planned_minutes, started_at, focused_minutes: Math.floor(focusMs / MINUTE), focused_seconds: Math.floor(focusMs / 1000), coins_earned, coins_lost };
  }

  end(now) {
    this.tick(now);
    const { initialBuildings } = this.session;
    const row = { ...this.record(), ended_at: new Date(now).toISOString() };
    const recap = { strays: this.strays.length, buildings: [...this.unlocked].filter(name => !initialBuildings.includes(name)) };
    this.session = null;
    return {
      recap,
      row,
    };
  }
}
