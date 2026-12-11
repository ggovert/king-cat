import { APPS, BUILDINGS, MINUTE, REASONS, THINKING, FocusGame, tallyBreaks } from "./game.mjs";
import { createStorage } from "./storage.mjs";

const $ = id => document.getElementById(id);
const TITLE = document.title;
const art = pose => `assets/${pose}.webp`;
const button = (label, fn, extra = "") => {
  const control = document.createElement("button");
  control.type = "button";
  control.className = `quiet ${extra}`;
  control.textContent = label;
  control.addEventListener("click", fn);
  return control;
};
const store = createStorage(status => {
  $("storage-status").textContent = status;
  if (!game.session) {
    game.coins = store.data.coins;
    game.unlocked = new Set(store.data.buildings);
  }
  if ($("history-content").parentNode.open) renderHistory();
});
const game = new FocusGame(store.data.coins, store.data.buildings);
const dialog = $("verdict");
const king = $("king");
const sprites = new Map();
const labelFor = count => `${count} stray${count === 1 ? "" : "s"}`;
let pip, lastFrame, lastPose = "happy", drag, closingAt = 0, celebrationUntil = 0;
let lastRenderedBuildings = "";

for (const app of APPS) {
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.name = "allow";
  input.value = app;
  const caption = document.createElement("span");
  caption.textContent = app;
  label.append(input, caption);
  $("allowed").append(label);
}

function buildingArt(building) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${building.art}" fill="#e7d0ef" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

function renderBuildings() {
  const active = BUILDINGS.filter(item => game.unlocked.has(item.name));
  const signature = active.map(item => item.name).join(",");
  if (`:${signature}` === lastRenderedBuildings) return;
  lastRenderedBuildings = `:${signature}`;
  $("buildings-count").textContent = `${active.length} / ${BUILDINGS.length} unlocked`;
  $("buildings").innerHTML = BUILDINGS.map(item => `
    <div class="building ${game.unlocked.has(item.name) ? "unlocked" : ""}" title="${item.name} · ${item.cost} gold">
      <b>${buildingArt(item)}</b><span>${item.name}</span><small>${item.cost}g</small>
    </div>`).join("");
  $("scene-building").innerHTML = active.length ? buildingArt(active.at(-1)) : "";
}

function renderHistory() {
  const sessions = [...store.data.sessions].sort((a, b) => b.started_at.localeCompare(a.started_at));
  const distractions = store.data.distractions;
  const days = new Map();
  const { sessions: totals, apps } = tallyBreaks(distractions);
  for (const row of sessions) {
    const day = new Date(row.started_at).toLocaleDateString(undefined, { day: "numeric", month: "short" });
    days.set(day, (days.get(day) ?? 0) + row.focused_minutes);
  }
  const container = $("history-content");
  const grid = document.createElement("div");
  grid.className = "history-grid";
  const maxMinutes = Math.max(1, ...days.values());
  const sections = [
    ["Focus by day", [...days].map(([day, count]) => ({ text: `${day}: ${count} min`, fraction: count / maxMinutes }))],
    ["Distractions by session", sessions.map(row => {
      const { breaks = 0, distractions = 0 } = totals.get(row.id) ?? {};
      return { text: `${row.task}: ${breaks} break${breaks === 1 ? "" : "s"} · ${distractions} distraction${distractions === 1 ? "" : "s"} · ${row.focused_minutes} min` };
    })],
    ["Top distracting apps", [...apps].sort((a, b) => b[1] - a[1]).map(([app, count]) => ({ text: `${app}: ${count}` }))],
  ];
  for (const [title, values] of sections) {
    const section = document.createElement("section");
    const heading = document.createElement("strong");
    heading.textContent = title;
    const list = document.createElement("ul");
    for (const { text, fraction } of (values.length ? values : [{ text: "Nothing to report yet." }]).slice(0, 7)) {
      const item = document.createElement("li");
      item.textContent = text;
      if (fraction !== undefined) {
        const bar = document.createElement("progress");
        bar.value = fraction;
        bar.setAttribute("aria-hidden", "true");
        item.append(bar);
      }
      list.append(item);
    }
    section.append(heading, list);
    grid.append(section);
  }
  const recent = document.createElement("p");
  recent.textContent = distractions.length
    ? "Recent breaks: " + distractions.slice(0, 5).map(row => `${row.app_label} (${row.seconds_away}s${row.counted ? "" : ", forgiven"})`).join(" · ")
    : "Your breaks will appear here after your first royal tribunal.";
  container.replaceChildren(grid, recent);
}
$("history-content").parentNode.addEventListener("toggle", renderHistory);

function moodFor(count, now) {
  if (count >= 5) return ["faint", "fainted", "“Tell my kingdom… I loved gold.”"];
  if (count >= 3) return ["fire", "furious", "“Guards! Shut the gates!”"];
  if (count === 2 || (count && now - game.strays[0].bornAt >= 20_000)) return ["crying", "heartbroken", "“My treasury… my trust…”"];
  if (count === 1) return ["shocked", "scandalized", "“An intruder?! In MY palace?!”"];
  if (now < celebrationUntil) return ["party", "delighted", "“A new building! Announce it!”"];
  if (game.session) return ["working", "focused", "“We build this kingdom together.”"];
  return ["happy", "pleased", "“A fine day to focus, my liege.”"];
}

function syncWallet(now) {
  const unlocked = [...game.unlocked];
  if (unlocked.some(name => !store.data.buildings.includes(name))) celebrationUntil = now + 4_000;
  if (game.coins !== store.data.coins || unlocked.length !== store.data.buildings.length) {
    store.wallet(game.coins, unlocked);
  }
}

function render(now = Date.now()) {
  syncWallet(now);
  const count = game.strays.length;
  const [pose, mood, speech] = moodFor(count, now);
  if (pose !== lastPose) {
    lastPose = pose;
    $("king-art").src = art(pose);
    king.dataset.pose = pose;
  }
  const values = {
    coins: game.coins, mood: `✧ ${mood}`, "stray-count": count ? `${labelFor(count)} · stealing gold` : "No strays",
    speech, "focus-note": count ? "Five focused minutes sends one stray away." : "The kingdom believes in you.",
  };
  for (const [id, value] of Object.entries(values)) if ($(id).textContent !== String(value)) $(id).textContent = value;
  const title = game.away && count ? `${labelFor(count)} ${count === 1 ? "is" : "are"} eating your gold!` : TITLE;
  if (document.title !== title) {
    document.title = title;
    document.querySelector('link[rel="icon"]').href = art(title === TITLE ? "happy" : pose);
  }
  renderBuildings();
  if (game.session) {
    const total = game.session.planned_minutes * MINUTE;
    const seconds = Math.ceil((total - game.session.focusMs) / 1000);
    $("clock").textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    $("progress").value = game.session.focusMs / total;
  }
  if (pip && !pip.closed) {
    pip.document.querySelector(".pip-status").textContent = count ? `${labelFor(count)} · ${game.coins} gold` : `${game.session ? $("clock").textContent + " · " : ""}${game.coins} gold`;
    pip.document.querySelector(".pip-speech").textContent = speech;
    const pipArt = pip.document.querySelector(".pip-cat");
    if (pipArt.dataset.pose !== pose) {
      pipArt.dataset.pose = pose;
      pipArt.src = new URL(art(pose), location.href).href;
    }
  }
  const ids = new Set(game.strays.map(stray => stray.id));
  for (const [id, sprite] of sprites) if (!ids.has(id)) {
    sprite.el.remove();
    sprite.duplicate?.remove();
    sprites.delete(id);
  }
  for (const stray of game.strays) {
    if (!sprites.has(stray.id)) {
      const el = document.createElement("div");
      el.className = "stray";
      const img = new Image();
      img.src = art("stray");
      img.alt = "";
      el.style.filter = `hue-rotate(${(stray.id * 47) % 360}deg) drop-shadow(1px 4px 1px #351c4b50)`;
      el.append(img);
      $("strays").append(el);
      sprites.set(stray.id, { id: stray.id, el, x: 15 + Math.random() * innerWidth * .7, y: 45 + Math.random() * innerHeight * .7, dx: Math.random() > .5 ? 1 : -1, dy: Math.random() > .5 ? 1 : -1 });
    }
    const sprite = sprites.get(stray.id);
    if (pip && !pip.closed && !sprite.duplicate?.isConnected) {
      sprite.duplicate = pip.document.importNode(sprite.el, true);
      sprite.duplicate.firstChild.src = new URL(art("stray"), location.href).href;
      pip.document.body.append(sprite.duplicate);
    }
    const leaving = stray.departure - now <= 550;
    sprite.el.classList.toggle("leaving", leaving);
    sprite.duplicate?.classList.toggle("leaving", leaving);
  }
}

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
function animate(time) {
  const step = Math.min(40, time - (lastFrame ?? time));
  lastFrame = time;
  for (const sprite of sprites.values()) {
    const maxX = Math.max(1, innerWidth - sprite.el.offsetWidth);
    const maxY = Math.max(1, innerHeight - sprite.el.offsetHeight);
    sprite.x += reducedMotion.matches ? 0 : sprite.dx * step * .115;
    sprite.y += reducedMotion.matches ? 0 : sprite.dy * step * .08;
    if (sprite.x < 0 || sprite.x > maxX) sprite.dx *= -1;
    if (sprite.y < 0 || sprite.y > maxY) sprite.dy *= -1;
    sprite.x = Math.max(0, Math.min(maxX, sprite.x));
    sprite.y = Math.max(0, Math.min(maxY, sprite.y));
    sprite.el.style.transform = `translate(${sprite.x}px,${sprite.y}px) scaleX(${sprite.dx})`;
    if (pip && !pip.closed && sprite.duplicate) {
      const width = sprite.duplicate.offsetWidth;
      const lane = pip.innerWidth * .22;
      const left = sprite.x / maxX * Math.max(0, lane - width) + (sprite.id % 2 ? 0 : pip.innerWidth - lane);
      const top = sprite.y / maxY * Math.max(0, pip.innerHeight - sprite.duplicate.offsetHeight);
      sprite.duplicate.style.transform = `translate(${left}px,${top}px) scaleX(${sprite.dx})`;
    }
  }
  requestAnimationFrame(animate);
}

function sessionRow() {
  const { id, task, allowed_apps, planned_minutes, started_at, focusMs, coins_earned, coins_lost } = game.session;
  return { id, task, allowed_apps, planned_minutes, started_at, focused_minutes: Math.floor(focusMs / MINUTE), coins_earned, coins_lost };
}

function finish(now) {
  if (!game.session) return;
  const { row, recap } = game.end(now);
  store.session(row);
  $("running").hidden = true;
  $("summary").hidden = false;
  $("summary-detail").textContent = `${row.focused_minutes} min focused · +${row.coins_earned} earned · −${row.coins_lost} stolen · ${labelFor(recap.strays)} at the gates.${recap.buildings.length ? " Unlocked: " + recap.buildings.join(", ") + "!" : ""}`;
  render(now);
}

function tick() {
  const now = Date.now();
  if (closingAt && now >= closingAt) {
    closingAt = 0;
    dialog.close();
    syncPipVerdict();
    game.resume(now);
    observeWindow();
  }
  game.tick(now);
  if (game.finished) {
    syncWallet(now);
    finish(now);
  } else if (game.session) {
    const row = sessionRow();
    const saved = store.data.sessions.find(item => item.id === row.id);
    if (row.coins_earned !== saved?.coins_earned || row.coins_lost !== saved?.coins_lost) store.session(row);
  }
  render(now);
}

$("setup").addEventListener("submit", event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const task = $("task").value.trim() || "My focus session";
  game.start({ id: crypto.randomUUID(), task, allowedApps: data.getAll("allow"), minutes: Number(data.get("duration")) }, Date.now());
  store.session(sessionRow());
  $("current-task").textContent = task;
  $("setup").hidden = true;
  $("running").hidden = false;
  tick();
});
$("end").addEventListener("click", () => {
  const now = Date.now();
  game.tick(now);
  syncWallet(now);
  finish(now);
});
$("again").addEventListener("click", () => {
  $("summary").hidden = true;
  $("setup").hidden = false;
  $("task").focus();
});

function ask(pending) {
  $("verdict-title").textContent = "Where did you go?";
  $("verdict-cat").src = art(game.strays.length >= 3 ? "crying" : "shocked");
  const seconds = Math.floor((pending.returnedAt - pending.leftAt) / 1000);
  $("verdict-line").textContent = `${seconds}s without a word. ${labelFor(pending.spawned)} in my halls. Explain yourself. ${pardonNotice()}`;
  const choices = [...REASONS, ...game.session.allowed_apps.filter(app => !REASONS.includes(app)), THINKING];
  $("reasons").replaceChildren(...choices.map(reason => button(reason, () => answer(reason), reason === THINKING ? "plea" : "")));
  dialog.showModal();
  syncPipVerdict();
}

function pardonNotice() {
  const remaining = game.pleasLeft;
  return remaining ? `${remaining} royal pardon${remaining === 1 ? "" : "s"} left.` : "No royal pardons left.";
}

function answer(reason) {
  const now = Date.now();
  const decision = game.answer(reason, now);
  if (!decision) return;
  store.distraction({ id: crypto.randomUUID(), ...decision.row });
  $("verdict-cat").src = art(decision.forgiven ? "forgiven" : "fire");
  $("verdict-title").textContent = decision.forgiven ? "Ohh okay, I forgive you." : decision.thinking ? "I don’t believe you." : "Such betrayal!";
  const verdict = decision.forgiven ? "Strays from this break, out! One by one!" : "The strays stay. Focus, and win the kingdom back.";
  $("verdict-line").textContent = decision.thinking ? `${verdict} ${pardonNotice()}` : verdict;
  $("reasons").replaceChildren(button("Back to the kingdom →", continueSession));
  syncPipVerdict();
  closingAt = now + 2_400;
  render(now);
}

function continueSession() {
  if (!closingAt) return;
  closingAt = Date.now();
  tick();
}
dialog.addEventListener("cancel", event => {
  event.preventDefault();
  continueSession();
});

function syncPipVerdict() {
  if (!pip || pip.closed) return;
  const popup = pip.document.querySelector(".pip-verdict");
  if (!dialog.open) {
    if (popup.open) popup.close();
    return;
  }
  const content = pip.document.importNode(dialog.firstElementChild, true);
  content.querySelector("img").src = $("verdict-cat").src;
  const actions = $("reasons").querySelectorAll("button");
  content.querySelectorAll("button").forEach((control, i) => control.addEventListener("click", () => actions[i].click()));
  popup.replaceChildren(content);
  if (!popup.open) popup.showModal();
}

function returnToKingdom() {
  const now = Date.now();
  const pending = game.return(now);
  if (pending) ask(pending);
  render(now);
}

function observeWindow() {
  if (!game.session) return;
  const now = Date.now();
  if ((!document.hidden && document.hasFocus()) || (pip && !pip.closed && pip.document.hasFocus())) {
    returnToKingdom();
  } else {
    game.leave(now);
    render(now);
  }
}
document.addEventListener("visibilitychange", observeWindow);
window.addEventListener("blur", () => setTimeout(observeWindow, 50));
window.addEventListener("focus", observeWindow);

function moveKing(x, y) {
  const left = Math.max(0, Math.min(innerWidth - king.offsetWidth, x));
  const top = Math.max(16, Math.min(innerHeight - king.offsetHeight, y));
  king.classList.add("dragged");
  king.style.left = left + "px";
  king.style.top = top + "px";
}

king.addEventListener("pointerdown", event => {
  if (event.button !== 0) return;
  const rect = king.getBoundingClientRect();
  drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top, moved: false };
  king.setPointerCapture(event.pointerId);
});
king.addEventListener("pointermove", event => {
  if (drag?.pointer !== event.pointerId) return;
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 4) return;
  drag.moved = true;
  moveKing(drag.left + dx, drag.top + dy);
});
for (const event of ["pointerup", "pointercancel"]) king.addEventListener(event, () => { drag = null; });
king.addEventListener("keydown", event => {
  if (event.key === "Escape" || event.key === "Home") {
    king.classList.remove("dragged");
    king.style.removeProperty("top");
    king.style.removeProperty("left");
    event.preventDefault();
    return;
  }
  const delta = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[event.key];
  if (!delta) return;
  const rect = king.getBoundingClientRect();
  moveKing(rect.left + delta[0], rect.top + delta[1]);
  event.preventDefault();
});
window.addEventListener("resize", () => {
  if (king.classList.contains("dragged")) moveKing(parseFloat(king.style.left), parseFloat(king.style.top));
});

const floatButton = $("float");
floatButton.hidden = typeof window.documentPictureInPicture?.requestWindow !== "function";
floatButton.addEventListener("click", async () => {
  if (pip && !pip.closed) {
    pip.close();
    return;
  }
  if (window.documentPictureInPicture) {
    try {
      pip = await window.documentPictureInPicture.requestWindow({ width: 276, height: 255 });
      try { pip.resizeTo(292, 290); } catch {}
      pip.document.title = "King Cat";
      for (const font of document.querySelectorAll('link[href^="https://fonts."]')) pip.document.head.append(pip.document.importNode(font, true));
      const sheet = pip.document.createElement("link");
      sheet.rel = "stylesheet";
      sheet.href = new URL("style.css", location.href).href;
      pip.document.head.append(sheet);
      pip.document.body.className = "pip";
      pip.document.body.innerHTML = '<div class="pip-status"></div><div class="pip-companion"><span class="pip-crown" aria-hidden="true">♛</span><img class="pip-cat" alt="King Cat"><p class="pip-speech"></p></div><dialog class="pip-verdict" aria-labelledby="verdict-title"></dialog>';
      pip.addEventListener("blur", () => setTimeout(observeWindow, 50));
      pip.addEventListener("focus", returnToKingdom);
      pip.document.addEventListener("pointerdown", returnToKingdom);
      pip.document.querySelector(".pip-verdict").addEventListener("cancel", event => {
        event.preventDefault();
        continueSession();
      });
      pip.addEventListener("pagehide", () => {
        for (const sprite of sprites.values()) {
          sprite.duplicate?.remove();
          sprite.duplicate = null;
        }
        pip = null;
        $("float").textContent = "↗ Float cat";
        setTimeout(observeWindow, 50);
      });
      floatButton.textContent = "Close floating cat";
      returnToKingdom();
      syncPipVerdict();
      return;
    } catch {}
  }
  if (king.classList.contains("dragged")) {
    king.classList.remove("dragged");
    king.style.removeProperty("top");
    king.style.removeProperty("left");
    $("king-hint").textContent = "Psst… drag the King anywhere.";
    return;
  }
  moveKing(innerWidth - king.offsetWidth - 16, innerHeight - king.offsetHeight - 40);
  $("king-hint").textContent = "Floating in this tab · drag to move.";
});

$("storage-status").textContent = store.status;
store.connect();
render();
setInterval(tick, 250);
requestAnimationFrame(animate);
