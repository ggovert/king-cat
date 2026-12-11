const $ = id => document.getElementById(id);
const get = () => chrome.storage.local.get(null);
const fmt = s => `${Math.floor(s / 60)}m ${s % 60}s`;

async function render() {
  const s = await get();
  $("coins").textContent = `${s.coins ?? 0} gold`;
  $("strays").textContent = `${s.strays || 0} stray${s.strays === 1 ? "" : "s"}`;
  $("focused").textContent = s.focus ? `${fmt(s.focus.focusedSeconds || 0)} focused` : "Not focusing";
  $("cloud").textContent = s.cloud || "Saved on this device";
  $("idle").hidden = !!s.focus;
  $("running").hidden = !s.focus;
  if (s.focus) $("current-task").textContent = s.focus.task;
  $("visible").checked = s.visible !== false;
  if (document.activeElement !== $("sites")) $("sites").value = (s.distracting || []).join("\n");
}

const sessionRow = (f, ended) => ({
  id: f.id, task: f.task, allowed_apps: [], planned_minutes: f.planned,
  focused_minutes: Math.min(f.planned, Math.floor((f.focusedSeconds || 0) / 60)),
  focused_seconds: Math.min(f.planned * 60, f.focusedSeconds || 0),
  started_at: f.startedAt, ended_at: ended || null, coins_earned: f.earned || 0, coins_lost: f.lost || 0,
});
const send = rows => chrome.runtime.sendMessage({ type: "save", rows }).catch(() => {});

$("start").onclick = async () => {
  const focus = {
    id: crypto.randomUUID(), task: $("task").value.trim() || "Royal business", planned: Number($("minutes").value),
    startedAt: new Date().toISOString(), focusedSeconds: 0, earned: 0, lost: 0,
  };
  await chrome.storage.local.set({ focus });
  send([["sessions", sessionRow(focus)]]);
};
$("end").onclick = async () => {
  const { focus, coins } = await get();
  if (!focus) return;
  await chrome.storage.local.set({ focus: null });
  send([["sessions", sessionRow(focus, new Date().toISOString())], ["profiles", { coins: coins ?? 0 }]]);
};
$("summon").onclick = async () => {
  const { strays = 0 } = await get();
  chrome.storage.local.set({ strays: Math.min(999, strays ? strays * 2 : 4) });
};
$("pardon").onclick = () => chrome.storage.local.set({ strays: 0 });
$("visible").onchange = e => chrome.storage.local.set({ visible: e.target.checked });
$("sites").onchange = e => chrome.storage.local.set({
  distracting: e.target.value.split(/\s+/).map(v => v.trim().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "")).filter(Boolean),
});

chrome.storage.onChanged.addListener(render);
render();
