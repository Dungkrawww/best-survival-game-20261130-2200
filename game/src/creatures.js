// creatures.js — the wolves of Ashenvale. One job: hunt the player at
// night, keep away from firelight, and die to the axe.

import { clamp, dist } from './utils.js';
import { hurtPlayer } from './player.js';
import { sfx } from './audio.js';

const WOLF_SPEED = 132;
const WOLF_ATTACK_RANGE = 36;
const WOLF_ATTACK_CD = 1.1;

export function createWolf(x, y) {
  return {
    x, y, hp: 30, maxHp: 30,
    state: 'hunt', // hunt | flee | stalk
    cd: 0,
    flash: 0,
    dead: false,
    growled: false,
    phase: Math.random() * Math.PI * 2,
  };
}

function nearestFire(G, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const b of G.buildings) {
    if (b.type !== 'fire' || !b.lit) continue;
    const d = dist(x, y, b.x, b.y);
    if (d < bestD) { bestD = d; best = b; }
  }
  return { fire: best, d: bestD };
}

export function spawnWolves(G, dt) {
  // Night only. The pack grows with the days survived.
  const night = G.time > 0.58 || G.time < 0.08;
  if (!night) return;
  const want = Math.min(2 + G.day, 6);
  const alive = G.wolves.filter((w) => !w.dead).length;
  if (alive >= want) return;
  G.wolfAcc = (G.wolfAcc || 0) + dt;
  if (G.wolfAcc < 2.5) return;
  G.wolfAcc = 0;
  const p = G.player;
  // Spawn at a random edge point, far from the player.
  for (let tries = 0; tries < 8; tries++) {
    const side = Math.floor(Math.random() * 4);
    const x = side === 0 ? 60 : side === 1 ? 2340 : 60 + Math.random() * 2280;
    const y = side === 2 ? 60 : side === 3 ? 1740 : 60 + Math.random() * 1680;
    if (dist(x, y, p.x, p.y) > 620) {
      G.wolves.push(createWolf(x, y));
      return;
    }
  }
}

export function tickWolves(G, dt) {
  const p = G.player;
  for (const w of G.wolves) {
    if (w.dead) continue;
    if (w.flash > 0) w.flash -= dt;
    if (w.cd > 0) w.cd -= dt;

    const { fire, d: fireD } = nearestFire(G, w.x, w.y);
    const dp = dist(w.x, w.y, p.x, p.y);

    // Firelight repels: a wolf will not step inside a lit campfire's glow.
    if (fire && fireD < 230) {
      w.state = 'flee';
      const a = Math.atan2(w.y - fire.y, w.x - fire.x);
      w.x += Math.cos(a) * WOLF_SPEED * 0.9 * dt;
      w.y += Math.sin(a) * WOLF_SPEED * 0.9 * dt;
      continue;
    }

    // Torchlight makes a wolf hesitate at arm's length.
    if (p.torch && dp < 130) {
      w.state = 'stalk';
      const a = Math.atan2(w.y - p.y, w.x - p.x);
      w.x += Math.cos(a) * 34 * dt;
      w.y += Math.sin(a) * 34 * dt;
      if (!w.growled) { w.growled = true; sfx.growl(); }
      continue;
    }

    w.state = 'hunt';
    const a = Math.atan2(p.y - w.y, p.x - w.x);
    // Wolves circle a little instead of beelining: harder to kite, fairer.
    const wobble = Math.sin(G.elapsed * 1.7 + w.phase) * 0.45;
    w.x += Math.cos(a + wobble) * WOLF_SPEED * dt;
    w.y += Math.sin(a + wobble) * WOLF_SPEED * dt;
    w.x = clamp(w.x, 24, 2376);
    w.y = clamp(w.y, 24, 1776);

    if (dp < WOLF_ATTACK_RANGE && w.cd <= 0) {
      w.cd = WOLF_ATTACK_CD;
      hurtPlayer(G, 8, w.x, w.y);
    }
  }
  // Drop the dead so the array stays short.
  for (let i = G.wolves.length - 1; i >= 0; i--) {
    if (G.wolves[i].dead) G.wolves.splice(i, 1);
  }
}
