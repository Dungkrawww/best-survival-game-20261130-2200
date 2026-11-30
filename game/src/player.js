// player.js — the survivor: movement, gathering, eating and health.
// One job: turn input into the player's actions and keep the body alive.

import { clamp, dist } from './utils.js';
import { sfx } from './audio.js';

export const PLAYER_SPEED = 175;
export const REACH = 118; // how far the hands reach, in pixels

export function createPlayer(x, y) {
  return {
    x, y, r: 16,
    hp: 100, maxHp: 100,
    hunger: 100, maxHunger: 100,
    face: 1, // -1 left, 1 right
    moving: false,
    swing: 0, // axe-swing animation timer
    swingTarget: null,
    hurtAt: -99, // last damage time, for regen delay
    hasAxe: false,
    torch: false,
    steps: 0,
  };
}

export function addFloat(G, x, y, text, color) {
  // Stack floats that land on the same spot so "Torch lit!" never sits
  // exactly on top of "Campfire lit!".
  let dy = 0;
  for (const f of G.floats) {
    if (Math.abs(f.x - x) < 70 && Math.abs(f.y - y) < 24) dy -= 18;
  }
  G.floats.push({ x, y: y + dy, text, color: color || '#ffe9a8', life: 1.15 });
}

export function give(G, item, n, silent) {
  G.inv[item] = (G.inv[item] || 0) + n;
  G.score.gathered += n;
  if (!silent) addFloat(G, G.player.x, G.player.y - 30, `+${n} ${item}`, '#bfe3a0');
}

// Nearest harvestable thing to a world point, within maxDist.
export function nearestResource(G, wx, wy, maxDist) {
  let best = null;
  let bestD = maxDist;
  const consider = (list, type) => {
    for (const o of list) {
      if (o.hp !== undefined && o.hp <= 0) continue;
      if (type === 'bush' && o.berries <= 0) continue;
      if (type === 'tuft' && o.amount <= 0) continue;
      const d = dist(wx, wy, o.x, o.y);
      if (d < bestD) { bestD = d; best = { type, obj: o, d }; }
    }
  };
  consider(G.world.trees, 'tree');
  consider(G.world.rocks, 'rock');
  consider(G.world.bushes, 'bush');
  consider(G.world.tufts, 'tuft');
  return best;
}

export function hurtPlayer(G, dmg, fromX, fromY) {
  const p = G.player;
  p.hp = clamp(p.hp - dmg, 0, p.maxHp);
  p.hurtAt = G.elapsed;
  G.shake = Math.min(9, (G.shake || 0) + 5);
  addFloat(G, p.x, p.y - 34, `-${dmg}`, '#ff7a6b');
  sfx.hurt();
  if (p.hp <= 0 && G.state === 'play') {
    G.state = 'over';
    sfx.gameover();
  }
}

export function eatBerry(G) {
  const p = G.player;
  if ((G.inv.berry || 0) <= 0) { sfx.denied(); G.toast = 'No berries — pick a bush with E'; G.toastAt = G.elapsed; return; }
  if (p.hunger >= p.maxHunger) { sfx.denied(); G.toast = 'Already full'; G.toastAt = G.elapsed; return; }
  G.inv.berry -= 1;
  p.hunger = clamp(p.hunger + 25, 0, p.maxHunger);
  addFloat(G, p.x, p.y - 30, '+25 hunger', '#ffd27a');
  sfx.eat();
}

export function eatRoast(G) {
  const p = G.player;
  if ((G.inv.roast || 0) <= 0) { sfx.denied(); G.toast = 'No roast meat — cook meat at a campfire with C'; G.toastAt = G.elapsed; return; }
  if (p.hunger >= p.maxHunger) { sfx.denied(); G.toast = 'Already full'; G.toastAt = G.elapsed; return; }
  G.inv.roast -= 1;
  p.hunger = clamp(p.hunger + 50, 0, p.maxHunger);
  p.hp = clamp(p.hp + 8, 0, p.maxHp);
  addFloat(G, p.x, p.y - 30, '+50 hunger  +8 health', '#ffb27a');
  sfx.eat();
}

// One action swing at the world point (wx, wy): chop, mine, pick or hit.
export function swingAt(G, wx, wy) {
  const p = G.player;
  if (p.swing > 0) return;
  p.swing = 0.28;
  p.swingTarget = { x: wx, y: wy };
  p.face = wx >= p.x ? 1 : -1;

  // Wolves first: an axe swing is also the only weapon.
  let wolf = null;
  let wolfD = 62;
  for (const w of G.wolves) {
    const d = dist(wx, wy, w.x, w.y);
    if (d < wolfD) { wolfD = d; wolf = w; }
  }
  if (wolf) {
    const dmg = p.hasAxe ? 26 : 12;
    wolf.hp -= dmg;
    wolf.flash = 0.15;
    wolf.x += (wolf.x - p.x) * 0.12;
    wolf.y += (wolf.y - p.y) * 0.12;
    addFloat(G, wolf.x, wolf.y - 22, `-${dmg}`, '#ffd27a');
    sfx.chop();
    if (wolf.hp <= 0) {
      wolf.dead = true;
      give(G, 'meat', 1, true);
      give(G, 'fiber', 2, true);
      addFloat(G, wolf.x, wolf.y - 30, '+1 meat  +2 fiber', '#bfe3a0');
      G.score.wolvesRepelled += 1;
      sfx.wolfDie();
    }
    return;
  }

  const hit = nearestResource(G, wx, wy, 64);
  if (!hit) {
    // A swing at empty air still costs a little nothing — just the animation.
    return;
  }
  const o = hit.obj;
  if (hit.type === 'tree') {
    o.hp -= p.hasAxe ? 2 : 1;
    o.shake = 0.25;
    sfx.chop();
    if (o.hp <= 0) {
      give(G, 'wood', 3);
      if (Math.random() < 0.5) give(G, 'fiber', 1, true);
      G.world.stumps.push({ x: o.x, y: o.y });
    }
  } else if (hit.type === 'rock') {
    o.hp -= p.hasAxe ? 2 : 1;
    sfx.mine();
    if (o.hp <= 0) give(G, 'stone', 3);
  } else if (hit.type === 'bush') {
    if (o.berries > 0) {
      const n = o.berries;
      o.berries = 0;
      o.regrow = 60;
      give(G, 'berry', n);
      sfx.pickup();
    }
  } else if (hit.type === 'tuft') {
    if (o.amount > 0) {
      const n = o.amount;
      o.amount = 0;
      give(G, 'fiber', n);
      sfx.pickup();
    }
  }
}

// E: gather the nearest thing in reach without aiming.
export function gatherNearest(G) {
  const p = G.player;
  const hit = nearestResource(G, p.x, p.y, REACH);
  if (!hit) return;
  if (hit.type === 'bush' || hit.type === 'tuft') {
    swingAt(G, hit.obj.x, hit.obj.y);
    return;
  }
  swingAt(G, hit.obj.x, hit.obj.y);
}

export function tickPlayer(G, dt, input) {
  const p = G.player;
  if (p.swing > 0) p.swing -= dt;

  // Movement: WASD or arrows, normalised so diagonals are not faster.
  let mx = 0;
  let my = 0;
  if (input.keys.has('w') || input.keys.has('arrowup')) my -= 1;
  if (input.keys.has('s') || input.keys.has('arrowdown')) my += 1;
  if (input.keys.has('a') || input.keys.has('arrowleft')) mx -= 1;
  if (input.keys.has('d') || input.keys.has('arrowright')) mx += 1;
  const len = Math.hypot(mx, my);
  p.moving = len > 0;
  if (len > 0) {
    mx /= len;
    my /= len;
    p.face = mx !== 0 ? Math.sign(mx) : p.face;
    const nx = clamp(p.x + mx * PLAYER_SPEED * dt, 24, 2400 - 24);
    const ny = clamp(p.y + my * PLAYER_SPEED * dt, 24, 1800 - 24);
    if (!collides(G, nx, p.y)) p.x = nx;
    if (!collides(G, p.x, ny)) p.y = ny;
    p.steps += PLAYER_SPEED * dt;
  }

  // Hunger drains; starvation drains health; a fed body slowly heals.
  p.hunger = clamp(p.hunger - dt * (100 / 260), 0, p.maxHunger);
  if (p.hunger <= 0) {
    p.hp = clamp(p.hp - dt * 3, 0, p.maxHp);
    if (p.hp <= 0 && G.state === 'play') {
      G.state = 'over';
      sfx.gameover();
    }
  } else if (p.hunger > 50 && G.elapsed - p.hurtAt > 5) {
    p.hp = clamp(p.hp + dt * 2, 0, p.maxHp);
  }

  // Bushes regrow their berries over a minute.
  for (const b of G.world.bushes) {
    if (b.berries <= 0 && b.regrow > 0) {
      b.regrow -= dt;
      if (b.regrow <= 0) b.berries = 3;
    }
  }
}

// Solid things: trees, rocks, walls and the pond's edge block walking.
export function collides(G, x, y) {
  const pond = G.world.pond;
  const pdx = (x - pond.x) / pond.rx;
  const pdy = (y - pond.y) / pond.ry;
  if (pdx * pdx + pdy * pdy < 0.92) return true;
  for (const t of G.world.trees) {
    if (t.hp > 0 && dist(x, y, t.x, t.y) < 20) return true;
  }
  for (const r of G.world.rocks) {
    if (r.hp > 0 && dist(x, y, r.x, r.y) < r.r * 0.8) return true;
  }
  for (const b of G.buildings) {
    if (b.type === 'wall' && Math.abs(x - b.x) < 26 && Math.abs(y - b.y) < 26) return true;
    if (b.type === 'fire' && dist(x, y, b.x, b.y) < 24) return true;
  }
  return false;
}
