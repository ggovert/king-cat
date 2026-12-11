(() => {
  if (window.top !== window || window.__kingCat) return;
  window.__kingCat = true;

  const MAX_SPRITES = 80;
  const art = pose => chrome.runtime.getURL(`assets/${pose}.webp`);
  const DRAMA = {
    happy: ["“The kingdom believes in you.”", "“Work, my loyal subject. I am watching.”", "“Peace reigns. For now.”"],
    party: ["“Gold! Announce it to the realm!”", "“Ten seconds of focus. A national holiday!”"],
    shocked: ["“An intruder?! In MY palace?!”", "“You… you opened THAT site?”", "“How dare you betray me like this!”"],
    crying: ["“My treasury… my trust…”", "“Three thousand years of loyalty, and THIS?”", "“Go then. Go to your TikTok.”"],
    fire: ["“Guards! Shut the gates!”", "“They breed like rumors in the court!”", "“I will remember this. Forever.”"],
    faint: ["“Tell my kingdom… I loved gold…”", "“The strays… they are everywhere…”", "“This is how a dynasty ends.”"],
    suspicious: ["“Where are you going?”", "“I saw that tab.”"],
  };

  let state = {};
  let lastTick = performance.now(), lastSave = 0, distractedSince = 0, lastMood = "", lineAt = 0;
  const sprites = [];

  const host = document.createElement("div");
  host.id = "king-cat-overlay";
  host.style.cssText = "all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;";
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `
    <style>
      * { box-sizing: border-box; font-family: "Comic Sans MS", "Chalkboard SE", "Marker Felt", cursive; }
      .king { position: fixed; width: 132px; pointer-events: auto; cursor: grab; user-select: none; touch-action: none;
        filter: drop-shadow(2px 6px 2px #351c4b55); transition: transform .2s; }
      .king:active { cursor: grabbing; }
      .king img { width: 100%; display: block; -webkit-user-drag: none; }
      .king.drama { animation: drama .6s ease; }
      @keyframes drama { 0% { transform: scale(1) } 25% { transform: scale(1.35) rotate(-8deg) } 50% { transform: scale(1.2) rotate(6deg) } 100% { transform: scale(1) } }
      .bubble { position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%); margin-bottom: 4px; width: max-content; max-width: 220px;
        background: #fffdf6; color: #351c4b; border: 2.5px solid #351c4b; border-radius: 18px 18px 18px 4px; padding: 7px 11px;
        font-size: 13px; line-height: 1.25; font-weight: 700; box-shadow: 3px 3px 0 #351c4b; }
      .badge { position: absolute; top: 2px; right: -4px; background: #d6455d; color: #fff; border: 2px solid #351c4b; border-radius: 99px;
        font-size: 12px; font-weight: 800; padding: 1px 7px; }
      .badge.gold { top: auto; bottom: 2px; background: #f5c542; color: #351c4b; }
      .stray { position: fixed; left: 0; top: 0; width: 70px; pointer-events: auto; cursor: pointer; will-change: transform; }
      .stray img { width: 100%; display: block; -webkit-user-drag: none; }
      .poof { transition: opacity .3s, transform .3s; opacity: 0 !important; }
    </style>
    <div class="king"><div class="bubble"></div><img alt="King Cat"><span class="badge"></span><span class="badge gold"></span></div>`;
  const king = root.querySelector(".king");
  const kingImg = king.querySelector("img");
  const bubble = king.querySelector(".bubble");
  const [strayBadge, goldBadge] = king.querySelectorAll(".badge");
  document.querySelectorAll("#king-cat-overlay").forEach(stale => stale.remove());
  (document.body || document.documentElement).append(host);

  const isDistracting = () => (state.distracting || []).some(d => location.hostname === d || location.hostname.endsWith(`.${d}`));
  const active = () => document.visibilityState === "visible" && document.hasFocus();
  const save = patch => { Object.assign(state, patch); chrome.storage.local.set(patch); };
  const send = rows => chrome.runtime.sendMessage({ type: "save", rows }).catch(() => {});

  function mood(now) {
    const n = state.strays || 0;
    if (n >= 20) return "faint";
    if (n >= 6) return "fire";
    if (n >= 2) return "crying";
    if (n === 1) return "shocked";
    if (state.focus && isDistracting()) return "suspicious";
    if (now < (state.partyUntil || 0)) return "party";
    return "happy";
  }

  function render(now = Date.now()) {
    host.style.display = state.visible === false ? "none" : "";
    const m = mood(now);
    if (m !== lastMood || now - lineAt > 6000) {
      const lines = DRAMA[m];
      bubble.textContent = lines[Math.floor(Math.random() * lines.length)];
      if (m !== lastMood && lastMood) { king.classList.remove("drama"); void king.offsetWidth; king.classList.add("drama"); }
      kingImg.src = art(m);
      lastMood = m; lineAt = now;
    }
    const n = state.strays || 0;
    strayBadge.textContent = n ? `${n} stray${n === 1 ? "" : "s"}` : "";
    strayBadge.style.display = n ? "" : "none";
    goldBadge.textContent = `${state.coins ?? 0}g`;
    syncSprites(Math.min(n, MAX_SPRITES));
  }

  function placeKing() {
    const p = state.pos || { x: 24, y: innerHeight - 190 };
    king.style.left = `${Math.max(0, Math.min(innerWidth - 132, p.x))}px`;
    king.style.top = `${Math.max(60, Math.min(innerHeight - 120, p.y))}px`;
  }

  function spawnSprite(fromKing) {
    const el = document.createElement("div");
    el.className = "stray";
    el.innerHTML = `<img alt="stray cat">`;
    el.firstChild.src = art("stray");
    const id = sprites.length + Math.random() * 1000;
    el.style.filter = `hue-rotate(${Math.floor(id * 47) % 360}deg) drop-shadow(1px 4px 1px #351c4b50)`;
    const box = fromKing ? king.getBoundingClientRect() : null;
    const speed = 160 + Math.random() * 260, angle = Math.random() * Math.PI * 2;
    const s = {
      el, x: box ? box.left + 30 : Math.random() * (innerWidth - 70), y: box ? box.top + 20 : Math.random() * (innerHeight - 60),
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, spin: Math.random() * 360, vs: (Math.random() - .5) * 240,
      scale: .7 + Math.random() * .6,
    };
    el.addEventListener("click", e => { e.stopPropagation(); shoo(s); });
    root.append(el);
    sprites.push(s);
  }

  function syncSprites(target) {
    while (sprites.length < target) spawnSprite(sprites.length > 0);
    while (sprites.length > target) {
      const s = sprites.pop();
      s.el.classList.add("poof");
      setTimeout(() => s.el.remove(), 300);
    }
  }

  function shoo(s) {
    if (state.focus && isDistracting()) {
      bubble.textContent = "“Cut one down and two return! Leave this site!”";
      lineAt = Date.now();
      save({ strays: Math.min(999, (state.strays || 0) + 1) });
    } else {
      const i = sprites.indexOf(s);
      if (i >= 0) { sprites.splice(i, 1); s.el.classList.add("poof"); setTimeout(() => s.el.remove(), 300); }
      save({ strays: Math.max(0, (state.strays || 0) - 1) });
    }
    render();
  }

  function animate(t) {
    const dt = Math.min(.05, (t - lastTick) / 1000);
    lastTick = t;
    const chaos = 1 + Math.min(2, (state.strays || 0) / 20);
    for (const s of sprites) {
      s.x += s.vx * dt * chaos; s.y += s.vy * dt * chaos; s.spin += s.vs * dt;
      if (s.x < 0 || s.x > innerWidth - 70) { s.vx *= -1; s.x = Math.max(0, Math.min(innerWidth - 70, s.x)); }
      if (s.y < 0 || s.y > innerHeight - 60) { s.vy *= -1; s.y = Math.max(0, Math.min(innerHeight - 60, s.y)); }
      if (Math.random() < .01) { s.vx += (Math.random() - .5) * 200; s.vy += (Math.random() - .5) * 200; }
      s.el.style.transform = `translate(${s.x}px, ${s.y}px) rotate(${Math.sin(s.spin / 40) * 25}deg) scale(${s.vx < 0 ? -s.scale : s.scale}, ${s.scale})`;
    }
    requestAnimationFrame(animate);
  }

  // Game tick: only the visible tab drives the shared state.
  setInterval(() => {
    if (!active() || !state.focus) { if (distractedSince) leaveDistraction(); return; }
    const now = Date.now();
    const f = state.focus;
    if (isDistracting()) {
      if (!distractedSince) distractedSince = now;
      const away = now - distractedSince;
      if (away >= 2500 && now - (f.lastBreed || 0) >= 2500) {
        const n = state.strays || 0;
        save({ strays: Math.min(999, n ? n * 2 : 1), focus: { ...f, lastBreed: now } });
      }
    } else {
      if (distractedSince) leaveDistraction();
      const focused = Math.min(f.planned * 60, (f.focusedSeconds || 0) + 1);
      const patch = { focus: { ...f, focusedSeconds: focused } };
      if (focused % 10 === 0) {
        patch.coins = (state.coins || 0) + 1;
        patch.focus.earned = (f.earned || 0) + 1;
        patch.partyUntil = now + 2500;
      }
      if (state.strays && focused % 5 === 0) patch.strays = state.strays - 1;
      if (state.strays && focused % 10 === 0 && (state.coins || 0) > 0) {
        patch.coins = (patch.coins ?? state.coins) - 1;
        patch.focus.lost = (f.lost || 0) + 1;
      }
      if (focused >= f.planned * 60) {
        const done = patch.focus;
        patch.focus = null;
        patch.partyUntil = now + 5000;
        send([["sessions", {
          id: done.id, task: done.task, allowed_apps: [], planned_minutes: done.planned, focused_minutes: done.planned,
          focused_seconds: focused, started_at: done.startedAt, ended_at: new Date(now).toISOString(),
          coins_earned: done.earned || 0, coins_lost: done.lost || 0,
        }], ["profiles", { coins: patch.coins ?? state.coins ?? 0 }]]);
      }
      save(patch);
    }
    render(now);
  }, 1000);

  function leaveDistraction() {
    const now = Date.now();
    const seconds = Math.round((now - distractedSince) / 1000);
    distractedSince = 0;
    if (!state.focus || seconds < 10) return;
    send([["distractions", {
      id: crypto.randomUUID(), session_id: state.focus.id, left_at: new Date(now - seconds * 1000).toISOString(),
      returned_at: new Date(now).toISOString(), seconds_away: seconds, app_label: location.hostname.replace(/^www\./, ""), counted: true,
    }]]);
  }
  addEventListener("visibilitychange", () => { if (!active() && distractedSince) leaveDistraction(); });
  addEventListener("pagehide", () => { if (distractedSince) leaveDistraction(); });

  let drag;
  king.addEventListener("pointerdown", e => {
    drag = { dx: e.clientX - king.offsetLeft, dy: e.clientY - king.offsetTop, moved: false };
    king.setPointerCapture(e.pointerId);
  });
  king.addEventListener("pointermove", e => {
    if (!drag) return;
    drag.moved = true;
    king.style.left = `${e.clientX - drag.dx}px`;
    king.style.top = `${e.clientY - drag.dy}px`;
  });
  king.addEventListener("pointerup", () => {
    if (drag?.moved) save({ pos: { x: king.offsetLeft, y: king.offsetTop } });
    else { lineAt = 0; render(); }
    drag = null;
  });
  addEventListener("resize", placeKing);

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    for (const [k, v] of Object.entries(changes)) state[k] = v.newValue;
    if (changes.pos) placeKing();
    render();
  });
  chrome.storage.local.get(null).then(s => { state = s; placeKing(); render(); requestAnimationFrame(animate); });
})();
