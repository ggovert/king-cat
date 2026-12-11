const key = "kingcat.companion.v1";
const layer = new URLSearchParams(location.search).get("layer") || "both";
const art = document.getElementById("king");
const speech = document.getElementById("speech");
const status = document.getElementById("status");
const playground = document.getElementById("strays");
const sprites = new Map();
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

document.body.dataset.layer = layer;
document.getElementById("open").addEventListener("click", event => {
  if (!window.kingCatDesktop) return;
  event.preventDefault();
  window.kingCatDesktop.openDashboard();
});

if (window.kingCatDesktop?.hoverPassThrough) {
  let interactive = false;
  const updateInteractive = enabled => {
    if (interactive === enabled) return;
    interactive = enabled;
    window.kingCatDesktop.setInteractive(enabled);
    document.body.toggleAttribute("data-crown-drag", enabled);
  };
  document.addEventListener("mousemove", event => {
    updateInteractive(!!document.elementFromPoint(event.clientX, event.clientY)?.closest("#open, #crown"));
  });
  document.documentElement.addEventListener("mouseleave", () => updateInteractive(false));
} else if (window.kingCatDesktop) {
  document.body.toggleAttribute("data-crown-drag", true);
  const elements = [...document.querySelectorAll("#open, #crown, #speech, #status")];
  const updateShape = () => window.kingCatDesktop.setShape(elements.flatMap(element => {
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) return [];
    const x = Math.max(0, Math.floor(rect.left) - 4);
    const y = Math.max(0, Math.floor(rect.top) - 4);
    return [{ x, y, width: Math.min(innerWidth, Math.ceil(rect.right) + 4) - x,
      height: Math.min(innerHeight, Math.ceil(rect.bottom) + 4) - y }];
  }));
  const observer = new ResizeObserver(updateShape);
  elements.forEach(element => observer.observe(element));
}

function render(state) {
  if (!state) return;
  if (layer !== "strays") {
    art.src = `assets/${state.pose}.webp`;
    speech.textContent = state.speech;
    status.textContent = [state.clock, state.coins + " gold"].filter(Boolean).join(" · ");
  }
  if (layer === "king") return;
  const ids = new Set(state.strays.map(item => item.id));
  for (const [id, sprite] of sprites) if (!ids.has(id)) {
    sprite.image.remove();
    sprites.delete(id);
  }
  for (const stray of state.strays) {
    if (!sprites.has(stray.id)) {
      const image = document.createElement("img");
      image.alt = "";
      image.className = "rogue";
      image.src = "assets/stray.webp";
      image.style.filter = `hue-rotate(${stray.id * 47 % 360}deg) drop-shadow(1px 4px 1px #35253a80)`;
      playground.append(image);
      sprites.set(stray.id, { image, x: Math.random() * innerWidth, y: Math.random() * innerHeight, vx: (Math.random() < .5 ? -1 : 1) * (.22 + Math.random() * .32), vy: (Math.random() < .5 ? -1 : 1) * (.19 + Math.random() * .28) });
    }
    sprites.get(stray.id).image.classList.toggle("leaving", stray.leaving);
  }
}

function read(value) {
  try { render(JSON.parse(value)); } catch {}
}
try { read(localStorage.getItem(key)); } catch {}
window.addEventListener("storage", event => { if (event.key === key) read(event.newValue); });

let lastFrame;
function fly(now) {
  const step = reducedMotion.matches ? 0 : Math.min(50, now - (lastFrame ?? now));
  lastFrame = now;
  for (const sprite of sprites.values()) {
    const maxX = Math.max(0, innerWidth - sprite.image.offsetWidth);
    const maxY = Math.max(0, innerHeight - sprite.image.offsetHeight);
    sprite.x += sprite.vx * step;
    sprite.y += sprite.vy * step;
    if (sprite.x < 0 || sprite.x > maxX) sprite.vx *= -1;
    if (sprite.y < 0 || sprite.y > maxY) sprite.vy *= -1;
    sprite.x = Math.max(0, Math.min(maxX, sprite.x));
    sprite.y = Math.max(0, Math.min(maxY, sprite.y));
    sprite.image.style.transform = `translate(${sprite.x}px,${sprite.y}px) scaleX(${Math.sign(sprite.vx)})`;
  }
  requestAnimationFrame(fly);
}
if (layer !== "king") requestAnimationFrame(fly);
