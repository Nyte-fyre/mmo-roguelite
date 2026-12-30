// Optional pixel-art sprites. Every PNG listed in sprites/sprites.json is loaded;
// anything missing keeps the built-in vector drawing, so art can be added piecemeal.
// A sprite wider than it is tall is treated as a horizontal strip of square frames.
export const SPR = {};

export async function loadSprites() {
  let names = [];
  try {
    const res = await fetch('sprites/sprites.json', { cache: 'no-cache' });
    if (res.ok) names = await res.json();
  } catch { /* no sprites yet */ }
  await Promise.all(names.map(n => new Promise(resolve => {
    const img = new Image();
    img.onload = () => { SPR[n] = img; resolve(); };
    img.onerror = () => resolve();
    img.src = `sprites/${n}.png`;
  })));
  return Object.keys(SPR).length;
}

// Draw sprite `name` centred at (x, y), `size` world units tall.
// Returns false if the sprite is not available (caller draws the fallback).
export function drawSprite(ctx, name, x, y, size, { flip = false, time = 0, fps = 8, alpha = 1, rot = 0 } = {}) {
  const img = SPR[name];
  if (!img) return false;
  const frames = Math.max(1, Math.round(img.width / img.height));
  const fw = img.width / frames;
  const f = frames > 1 ? Math.floor(time * fps) % frames : 0;
  const w = size * (fw / img.height);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(img, f * fw, 0, fw, img.height, -w / 2, -size / 2, w, size);
  ctx.restore();
  return true;
}

// HTML for a menu/HUD icon: the sprite if present, otherwise the emoji fallback.
export function iconHtml(name, emoji) {
  if (SPR[name]) return `<img src="sprites/${name}.png" alt="" style="width:100%;height:100%;object-fit:contain;image-rendering:pixelated">`;
  return emoji;
}
