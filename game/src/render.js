// render.js — every pixel the player sees: the world, the survivor, the
// wolves, the fires, and the HUD in the same hand-drawn art.
// One job: draw the state. It never changes the state.

import { clamp, lerp, dist } from './utils.js';
import { daylightAt, clockLabel, isNight } from './world.js';
import { RECIPES, canAfford } from './craft.js';

const VW = 1280;
const VH = 800;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, back) {
  ctx.fillStyle = back;
  rr(ctx, x, y, w, h, h / 2);
  ctx.fill();
  if (frac > 0.005) {
    ctx.fillStyle = fill;
    rr(ctx, x + 2, y + 2, Math.max(4, (w - 4) * clamp(frac, 0, 1)), h - 4, (h - 4) / 2);
    ctx.fill();
  }
}

function drawTree(ctx, t, time) {
  const sway = Math.sin(time * 1.1 + t.sway) * 2.5;
  ctx.save();
  ctx.translate(t.x + sway, t.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(2, 8, 22, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Trunk.
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(-4, -6, 8, 16);
  if (t.kind === 'pine') {
    ctx.fillStyle = '#2e5d33';
    ctx.beginPath();
    ctx.moveTo(0, -62); ctx.lineTo(20, -18); ctx.lineTo(-20, -18); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a7040';
    ctx.beginPath();
    ctx.moveTo(0, -48); ctx.lineTo(16, -10); ctx.lineTo(-16, -10); ctx.closePath();
    ctx.fill();
  } else if (t.kind === 'oak') {
    ctx.fillStyle = '#4a7a35';
    ctx.beginPath(); ctx.arc(0, -26, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5d9046';
    ctx.beginPath(); ctx.arc(-12, -18, 13, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(12, -18, 13, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#c9c2a8';
    ctx.fillRect(-3, -52, 6, 46);
    ctx.fillStyle = '#7fb069';
    ctx.beginPath(); ctx.arc(0, -56, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a7c686';
    ctx.beginPath(); ctx.arc(-9, -48, 9, 0, Math.PI * 2); ctx.fill();
  }
  // Chop marks: the tree thins as it is cut.
  if (t.hp < t.maxHp) {
    ctx.fillStyle = '#e8d8a8';
    ctx.fillRect(-3, -4, 6, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${t.hp}/${t.maxHp}`, 0, -66);
  }
  ctx.restore();
}

function drawRock(ctx, r) {
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(0, r.r * 0.5, r.r, r.r * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8d8d94';
  ctx.beginPath();
  ctx.moveTo(-r.r, r.r * 0.4);
  ctx.lineTo(-r.r * 0.6, -r.r * 0.7);
  ctx.lineTo(r.r * 0.4, -r.r * 0.85);
  ctx.lineTo(r.r, r.r * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a9a9b0';
  ctx.beginPath();
  ctx.moveTo(-r.r * 0.55, -r.r * 0.6);
  ctx.lineTo(r.r * 0.35, -r.r * 0.8);
  ctx.lineTo(r.r * 0.7, -r.r * 0.1);
  ctx.lineTo(-r.r * 0.2, -r.r * 0.15);
  ctx.closePath();
  ctx.fill();
  if (r.hp < r.maxHp) {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${r.hp}/${r.maxHp}`, 0, -r.r - 10);
  }
  ctx.restore();
}

function drawBush(ctx, b, time) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath(); ctx.ellipse(0, 6, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3f6b2f';
  ctx.beginPath(); ctx.arc(-10, -4, 12, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(10, -4, 12, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -12, 13, 0, Math.PI * 2); ctx.fill();
  if (b.berries > 0) {
    for (let i = 0; i < b.berries; i++) {
      const a = -0.6 + i * 0.6;
      ctx.fillStyle = '#c9405e';
      ctx.beginPath();
      ctx.arc(Math.sin(a) * 12, -10 + Math.cos(a * 1.3) * 6, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath(); ctx.arc(Math.sin(a) * 12 - 1, -11 + Math.cos(a * 1.3) * 6, 1.4, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('regrowing…', 0, -26);
  }
  ctx.restore();
}

function drawWolf(ctx, w, time) {
  ctx.save();
  ctx.translate(w.x, w.y);
  const run = Math.sin(time * 14 + w.phase) * 3;
  const face = w.state === 'flee' ? -1 : 1;
  ctx.scale(face, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath(); ctx.ellipse(0, 8, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = w.flash > 0 ? '#e8e8e8' : '#6f7480';
  // Body, head, ears, tail, legs.
  ctx.beginPath(); ctx.ellipse(0, -2, 20, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-18, -6); ctx.lineTo(-30, -14 + run * 0.4); ctx.lineTo(-26, 0); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(18, -10, 10, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(12, -18); ctx.lineTo(14, -26); ctx.lineTo(19, -18); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(20, -18); ctx.lineTo(23, -26); ctx.lineTo(27, -18); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#565b66';
  ctx.beginPath(); ctx.moveTo(26, -10); ctx.lineTo(33, -7); ctx.lineTo(26, -4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3c4048';
  ctx.fillRect(-14, 4, 5, 8 + run * 0.3);
  ctx.fillRect(-4, 4, 5, 8 - run * 0.3);
  ctx.fillRect(6, 4, 5, 8 + run * 0.3);
  ctx.fillRect(14, 4, 5, 8 - run * 0.3);
  // Eyes glow at night.
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.arc(21, -12, 2.2, 0, Math.PI * 2); ctx.fill();
  // Health pips when hurt.
  if (w.hp < w.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-18, -34, 36, 5);
    ctx.fillStyle = '#e05252';
    ctx.fillRect(-17, -33, 34 * clamp(w.hp / w.maxHp, 0, 1), 3);
  }
  ctx.restore();
}

function drawPlayer(ctx, p, time) {
  ctx.save();
  ctx.translate(p.x, p.y);
  const bob = p.moving ? Math.sin(time * 12) * 2 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 12, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak.
  ctx.fillStyle = '#7a4a2b';
  ctx.beginPath();
  ctx.moveTo(0, -26 + bob * 0.3);
  ctx.lineTo(13, 10);
  ctx.lineTo(-13, 10);
  ctx.closePath();
  ctx.fill();
  // Hood + face.
  ctx.fillStyle = '#8d5a35';
  ctx.beginPath(); ctx.arc(0, -22 + bob * 0.3, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath(); ctx.arc(p.face * 3, -21 + bob * 0.3, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b2118';
  ctx.beginPath(); ctx.arc(p.face * 5, -22 + bob * 0.3, 1.6, 0, Math.PI * 2); ctx.fill();
  // Satchel.
  ctx.fillStyle = '#5d3a22';
  ctx.fillRect(p.face * -12, -8, 8, 10);
  // Axe in hand when crafted; swing arcs it.
  if (p.hasAxe || p.swing > 0) {
    const sw = p.swing > 0 ? (0.28 - p.swing) / 0.28 : 0;
    const ang = -0.9 + sw * 2.2;
    ctx.save();
    ctx.translate(p.face * 12, -6);
    ctx.rotate(p.face * ang);
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(-2, -4, 4, 22);
    ctx.fillStyle = '#c8c8d0';
    ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(12, -4); ctx.lineTo(0, 2); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // Torch flame in the other hand.
  if (p.torch) {
    const fl = 5 + Math.sin(time * 13) * 2;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.ellipse(p.face * -14, -20 - fl * 0.4, 5, 6 + fl * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.ellipse(p.face * -14, -18, 2.6, 4 + fl * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(p.face * -16, -14, 4, 12);
  }
  ctx.restore();
}

function drawFire(ctx, b, time) {
  ctx.save();
  ctx.translate(b.x, b.y);
  // Stone ring.
  ctx.fillStyle = '#7d7d84';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 20, Math.sin(a) * 12, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Logs.
  ctx.strokeStyle = '#5d3a22';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-12, 4); ctx.lineTo(12, -2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-12, -2); ctx.lineTo(12, 4); ctx.stroke();
  // Flames.
  const f1 = 14 + Math.sin(time * 11) * 4;
  const f2 = 10 + Math.sin(time * 13 + 2) * 3;
  ctx.fillStyle = '#ff7a2a';
  ctx.beginPath();
  ctx.moveTo(0, -30 - f1);
  ctx.quadraticCurveTo(12, -12, 6, 0);
  ctx.quadraticCurveTo(-8, -8, 0, -30 - f1);
  ctx.fill();
  ctx.fillStyle = '#ffc93e';
  ctx.beginPath();
  ctx.moveTo(0, -22 - f2);
  ctx.quadraticCurveTo(8, -8, 4, 0);
  ctx.quadraticCurveTo(-6, -6, 0, -22 - f2);
  ctx.fill();
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath();
  ctx.ellipse(0, -8, 4, 6 + f2 * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWall(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath(); ctx.ellipse(0, 10, 26, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a6a42';
  ctx.fillRect(-26, -14, 52, 22);
  ctx.fillStyle = '#a97e4f';
  ctx.fillRect(-26, -14, 52, 5);
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(-24, -20, 5, 28);
  ctx.fillRect(19, -20, 5, 28);
  ctx.restore();
}

function drawWorld(ctx, G) {
  const cam = G.camera;
  const x0 = Math.max(0, cam.x - 40);
  const y0 = Math.max(0, cam.y - 40);
  const x1 = Math.min(2400, cam.x + VW + 40);
  const y1 = Math.min(1800, cam.y + VH + 40);

  // Ground: meadow green with a warm dusk tint baked in.
  ctx.fillStyle = '#5d7a3d';
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  // Mown patches and dirt.
  for (let gx = Math.floor(x0 / 46); gx <= x1 / 46; gx++) {
    for (let gy = Math.floor(y0 / 46); gy <= y1 / 46; gy++) {
      const h = ((gx * 374761393 + gy * 668265263) | 0) >>> 0;
      const v = (h % 1000) / 1000;
      if (v < 0.16) {
        ctx.fillStyle = v < 0.08 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.05)';
        ctx.fillRect(gx * 46, gy * 46, 46, 46);
      }
      if (v > 0.93) {
        ctx.fillStyle = '#6d8a48';
        ctx.beginPath();
        ctx.moveTo(gx * 46 + 12, gy * 46 + 30);
        ctx.lineTo(gx * 46 + 16, gy * 46 + 18);
        ctx.lineTo(gx * 46 + 20, gy * 46 + 30);
        ctx.fill();
      }
    }
  }
  // Pond with sandy shore.
  const pond = G.world.pond;
  ctx.fillStyle = '#d9c48f';
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.rx + 26, pond.ry + 20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a7d8f';
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.ellipse(pond.x - 60, pond.y - 40, 90, 26, -0.3, 0, Math.PI * 2); ctx.fill();

  // Ember flowers glow faintly.
  for (const f of G.world.flowers) {
    if (f.x < x0 || f.x > x1 || f.y < y0 || f.y > y1) continue;
    ctx.fillStyle = f.hue;
    ctx.beginPath(); ctx.arc(f.x, f.y, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.arc(f.x - 1, f.y - 1, 1, 0, Math.PI * 2); ctx.fill();
  }
  // Stumps of felled trees.
  for (const s of G.world.stumps) {
    ctx.fillStyle = '#6b4a2f';
    ctx.beginPath(); ctx.arc(s.x, s.y, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a97e4f';
    ctx.beginPath(); ctx.arc(s.x, s.y, 7, 0, Math.PI * 2); ctx.fill();
  }
  // Fibre tufts.
  for (const t of G.world.tufts) {
    if (t.amount <= 0 || t.x < x0 || t.x > x1 || t.y < y0 || t.y > y1) continue;
    ctx.strokeStyle = '#a7c686';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(t.x + i * 5, t.y + 4);
      ctx.quadraticCurveTo(t.x + i * 7, t.y - 8, t.x + i * 9, t.y - 14);
      ctx.stroke();
    }
  }
  // Walls and fires sit on the ground, before trees and actors.
  for (const b of G.buildings) {
    if (b.type === 'wall') drawWall(ctx, b);
  }
  for (const b of G.buildings) {
    if (b.type === 'fire') drawFire(ctx, b, G.elapsed);
  }
  for (const r of G.world.rocks) {
    if (r.hp > 0) drawRock(ctx, r);
  }
  for (const b of G.world.bushes) drawBush(ctx, b, G.elapsed);
  // Trees and actors sorted by y so nearer things overlap farther ones.
  const actors = [];
  for (const t of G.world.trees) if (t.hp > 0) actors.push({ y: t.y, draw: () => drawTree(ctx, t, G.elapsed) });
  for (const w of G.wolves) if (!w.dead) actors.push({ y: w.y, draw: () => drawWolf(ctx, w, G.elapsed) });
  actors.push({ y: G.player.y, draw: () => drawPlayer(ctx, G.player, G.elapsed) });
  actors.sort((a, b) => a.y - b.y);
  for (const a of actors) a.draw();

  // Floating pickup text.
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  for (const f of G.floats) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;

  // Ash and embers drifting down.
  for (const p of G.particles) {
    ctx.globalAlpha = clamp(p.life / 2, 0, 0.8);
    ctx.fillStyle = p.kind === 'ember' ? '#ffb347' : 'rgba(220,220,220,0.9)';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

let lightCanvas = null;

function drawLighting(ctx, G) {
  const dl = daylightAt(G.time);
  // Day fades to a cold blue night; dusk goes orange first.
  const night = 1 - dl;
  if (night <= 0.02) return;
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VW;
    lightCanvas.height = VH;
  }
  const lctx = lightCanvas.getContext('2d');
  lctx.clearRect(0, 0, VW, VH);
  lctx.globalCompositeOperation = 'source-over';
  lctx.fillStyle = `rgba(8, 12, 34, ${0.62 * night})`;
  lctx.fillRect(0, 0, VW, VH);
  const dusk = clamp(1 - Math.abs(G.time - 0.5) * 6, 0, 1) * (1 - dl);
  if (dusk > 0.03) {
    lctx.fillStyle = `rgba(214, 96, 32, ${0.14 * dusk})`;
    lctx.fillRect(0, 0, VW, VH);
  }
  // Punch holes of light around fires and the torch, on the offscreen
  // canvas only — destination-out here never touches the world beneath.
  const holes = [];
  for (const b of G.buildings) {
    if (b.type === 'fire' && b.lit) holes.push({ x: b.x - G.camera.x, y: b.y - G.camera.y, r: 250 });
  }
  if (G.player.torch) holes.push({ x: G.player.x - G.camera.x, y: G.player.y - G.camera.y, r: 190 });
  lctx.globalCompositeOperation = 'destination-out';
  for (const h of holes) {
    const g = lctx.createRadialGradient(h.x, h.y, 10, h.x, h.y, h.r);
    g.addColorStop(0, 'rgba(0,0,0,0.95)');
    g.addColorStop(0.7, 'rgba(0,0,0,0.55)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath(); lctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); lctx.fill();
  }
  ctx.save();
  ctx.drawImage(lightCanvas, 0, 0);
  // Warm tint inside the light, drawn additively over the world.
  ctx.globalCompositeOperation = 'lighter';
  for (const b of G.buildings) {
    if (b.type !== 'fire' || !b.lit) continue;
    const sx = b.x - G.camera.x;
    const sy = b.y - G.camera.y;
    const g = ctx.createRadialGradient(sx, sy, 6, sx, sy, 240);
    g.addColorStop(0, 'rgba(255,150,50,0.20)');
    g.addColorStop(1, 'rgba(255,150,50,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, 240, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawHUD(ctx, G) {
  const p = G.player;
  const pad = 16;
  ctx.save();
  // Top-left panel: health, hunger, day clock.
  ctx.fillStyle = 'rgba(20,16,12,0.72)';
  rr(ctx, pad, pad, 300, 108, 10);
  ctx.fill();
  ctx.fillStyle = '#f5ead0';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SURVIVOR', pad + 14, pad + 22);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#e05252';
  ctx.fillText('♥', pad + 14, pad + 48);
  bar(ctx, pad + 34, pad + 36, 200, 14, p.hp / p.maxHp, '#e05252', 'rgba(0,0,0,0.55)');
  ctx.fillStyle = '#f5ead0';
  ctx.fillText(`${Math.ceil(p.hp)}`, pad + 240, pad + 48);
  ctx.fillStyle = '#e8a33d';
  ctx.fillText('🍗', pad + 14, pad + 74);
  bar(ctx, pad + 34, pad + 62, 200, 14, p.hunger / p.maxHunger, '#e8a33d', 'rgba(0,0,0,0.55)');
  ctx.fillStyle = '#f5ead0';
  ctx.fillText(`${Math.ceil(p.hunger)}`, pad + 240, pad + 74);
  const clock = clockLabel(G.time, G.day);
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(clock.text, pad + 14, pad + 100);
  ctx.font = '12px sans-serif';
  ctx.fillStyle = isNight(G.time) ? '#9db4ff' : '#ffd27a';
  ctx.fillText(clock.phase + (isNight(G.time) ? ' — wolves hunt' : ''), pad + 150, pad + 100);

  // Day-night dial, top centre.
  const cx = VW / 2;
  const cy = pad + 26;
  ctx.fillStyle = 'rgba(20,16,12,0.72)';
  ctx.beginPath(); ctx.arc(cx, cy, 30, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f5ead0';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 30, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 24, Math.PI, 0); ctx.stroke();
  const sunA = Math.PI + (G.time % 1) * Math.PI;
  const sx = cx + Math.cos(sunA) * 24;
  const sy = cy + Math.sin(sunA) * 24;
  ctx.fillStyle = isNight(G.time) ? '#dfe6ff' : '#ffd23e';
  ctx.beginPath(); ctx.arc(sx, sy, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f5ead0';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Score ${G.score.days * 100 + G.score.crafted * 15 + G.score.wolvesRepelled * 10 + G.score.gathered}`, cx, cy + 48);

  // Top-right: wolves nearby warning.
  const near = G.wolves.filter((w) => !w.dead && dist(w.x, w.y, p.x, p.y) < 420).length;
  if (near > 0) {
    ctx.fillStyle = 'rgba(120,20,16,0.8)';
    rr(ctx, VW - pad - 190, pad, 190, 34, 8);
    ctx.fill();
    ctx.fillStyle = '#ffd7d0';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`⚠ ${near} wolf${near > 1 ? 'ves' : ''} near!`, VW - pad - 95, pad + 22);
  }

  // Bottom inventory bar.
  const items = [
    ['wood', '🪵', 'Wood'],
    ['stone', '🪨', 'Stone'],
    ['berry', '🫐', 'Berries'],
    ['fiber', '🌾', 'Fiber'],
    ['meat', '🥩', 'Meat'],
    ['roast', '🍖', 'Roast'],
  ];
  const bw = 74;
  const bh = 64;
  const bx = (VW - items.length * (bw + 8)) / 2;
  const by = VH - bh - 14;
  for (let i = 0; i < items.length; i++) {
    const [id, icon, label] = items[i];
    const x = bx + i * (bw + 8);
    ctx.fillStyle = 'rgba(20,16,12,0.72)';
    rr(ctx, x, by, bw, bh, 8);
    ctx.fill();
    ctx.fillStyle = '#f5ead0';
    ctx.font = '20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(icon, x + bw / 2, by + 24);
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(String(G.inv[id] || 0), x + bw / 2, by + 43);
    ctx.font = '10px sans-serif';
    ctx.fillStyle = '#cbb98f';
    ctx.fillText(label, x + bw / 2, by + 58);
  }

  // Craft bar, above the inventory.
  const cw = 150;
  const ch = 46;
  const cx0 = (VW - RECIPES.length * (cw + 8)) / 2;
  const cy0 = by - ch - 10;
  for (let i = 0; i < RECIPES.length; i++) {
    const r = RECIPES[i];
    const x = cx0 + i * (cw + 8);
    const afford = canAfford(G, r);
    ctx.fillStyle = afford ? 'rgba(46,74,40,0.85)' : 'rgba(20,16,12,0.72)';
    rr(ctx, x, cy0, cw, ch, 8);
    ctx.fill();
    ctx.strokeStyle = afford ? '#8fce7a' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.5;
    rr(ctx, x, cy0, cw, ch, 8);
    ctx.stroke();
    ctx.fillStyle = '#f5ead0';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`[${r.key}] ${r.name}`, x + 10, cy0 + 18);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#cbb98f';
    const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    ctx.fillText(cost, x + 10, cy0 + 34);
  }

  // Toast message, centre-bottom.
  if (G.toast && G.elapsed - G.toastAt < 3.2) {
    ctx.globalAlpha = clamp(3.2 - (G.elapsed - G.toastAt), 0, 1);
    ctx.fillStyle = 'rgba(20,16,12,0.8)';
    const tw = ctx.measureText(G.toast).width + 28;
    rr(ctx, (VW - tw) / 2, by - ch - 58, tw, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(G.toast, VW / 2, by - ch - 38);
    ctx.globalAlpha = 1;
  }

  // Objective line, bottom-left.
  ctx.fillStyle = 'rgba(20,16,12,0.6)';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'left';
  const objective = G.day === 1 && G.score.crafted === 0
    ? 'Gather wood + stone, then craft a campfire [1] before night'
    : isNight(G.time)
      ? 'Night: stay in the firelight — wolves hunt in the dark'
      : 'Gather, craft, cook meat at the fire — survive the night';
  ctx.fillText(objective, pad, VH - 16);

  // Controls hint, bottom-right: shortened so it never reaches the
  // centred inventory bar (which ends at x≈890).
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(245,234,208,0.75)';
  ctx.fillText('WASD move · Click chop · E gather · 1-4 craft · F eat · C cook', VW - pad, VH - 16);
  ctx.restore();
}

function drawTitle(ctx, G) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,8,6,0.62)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('ASHENVALE', VW / 2, 250);
  ctx.fillStyle = '#f5ead0';
  ctx.font = '24px Georgia, serif';
  ctx.fillText('Survive the Ember Night', VW / 2, 292);
  ctx.font = '17px sans-serif';
  ctx.fillStyle = '#d8c9a3';
  ctx.fillText('Gather by day. Build by dusk. The wolves own the night.', VW / 2, 340);
  ctx.fillText('Chop wood · Mine stone · Pick berries · Craft a campfire · Cook the meat', VW / 2, 372);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText(G.blink ? 'Click or press Enter to begin' : ' ', VW / 2, 440);
  ctx.font = '14px sans-serif';
  ctx.fillStyle = '#bfae8a';
  ctx.fillText('WASD move · Click to chop, mine and fight · E gather · 1-4 craft · F eat · C cook · Q torch', VW / 2, 500);
  ctx.restore();
}

function drawGameOver(ctx, G) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,8,6,0.72)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e05252';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText('THE NIGHT TOOK YOU', VW / 2, 280);
  ctx.fillStyle = '#f5ead0';
  ctx.font = '20px sans-serif';
  const score = G.score.days * 100 + G.score.crafted * 15 + G.score.wolvesRepelled * 10 + G.score.gathered;
  ctx.fillText(`You survived ${G.day - 1} day${G.day - 1 === 1 ? '' : 's'}  ·  Score ${score}`, VW / 2, 330);
  ctx.fillText(`Crafted ${G.score.crafted} · Gathered ${G.score.gathered} · Wolves driven off ${G.score.wolvesRepelled}`, VW / 2, 362);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('Press R to try again', VW / 2, 430);
  ctx.restore();
}

function drawPaused(ctx, G) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,8,6,0.55)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.fillStyle = '#f5ead0';
  ctx.font = 'bold 40px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', VW / 2, 400);
  ctx.font = '16px sans-serif';
  ctx.fillText('Press P to continue', VW / 2, 436);
  ctx.restore();
}

export function render(G) {
  const canvas = G.canvas;
  const ctx = G.ctx;
  ctx.save();
  // Camera shake on hurt.
  const shx = G.shake ? (Math.random() - 0.5) * G.shake : 0;
  const shy = G.shake ? (Math.random() - 0.5) * G.shake : 0;
  ctx.translate(-Math.round(G.camera.x + shx), -Math.round(G.camera.y + shy));
  drawWorld(ctx, G);
  ctx.restore();

  // Night darkness is a screen-space overlay (it must not scroll).
  drawLighting(ctx, G);

  // HUD and screens are screen-space: draw with the identity transform,
  // not the camera transform (the world above already scrolled).
  if (G.state === 'play' || G.state === 'over') drawHUD(ctx, G);
  if (G.state === 'title') drawTitle(ctx, G);
  if (G.state === 'over') drawGameOver(ctx, G);
  if (G.paused) drawPaused(ctx, G);
  // Low-health vignette.
  if (G.state === 'play' && G.player.hp < 30) {
    const g = ctx.createRadialGradient(640, 400, 260, 640, 400, 640);
    g.addColorStop(0, 'rgba(180,20,10,0)');
    g.addColorStop(1, `rgba(180,20,10,${0.35 * (1 - G.player.hp / 30)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VW, VH);
  }
}
