// world.js — the island of Ashenvale: terrain, resources, the day-night
// clock and drifting ash. One job: build the world and advance its clock.

import { clamp, makeRng, pick, hash2 } from './utils.js';

export const WORLD_W = 2400;
export const WORLD_H = 1800;
export const DAY_LENGTH_S = 150; // one full day-night cycle, in seconds

// time 0.00 = 06:00 dawn, 0.25 = noon, 0.50 = 18:00 dusk, 0.75 = midnight.
export function daylightAt(time) {
  return clamp(0.5 + 0.5 * Math.cos((time - 0.25) * Math.PI * 2), 0, 1);
}

export function isNight(time) {
  return daylightAt(time) < 0.35;
}

export function clockLabel(time, day) {
  const hours = (6 + time * 24) % 24;
  const h = Math.floor(hours);
  const m = Math.floor((hours - h) * 60);
  const hh = String(h).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  const phase = time < 0.2 || time >= 0.9 ? 'Dawn'
    : time < 0.45 ? 'Day'
    : time < 0.6 ? 'Dusk' : 'Night';
  return { text: `Day ${day} — ${hh}:${mm}`, phase };
}

export function buildWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    seed,
    pond: { x: 1760, y: 480, rx: 260, ry: 170 },
    trees: [],
    rocks: [],
    bushes: [],
    tufts: [],
    flowers: [],
    stumps: [],
  };
  // A pond in the north-east, sandy shore around it.
  const inPond = (x, y) => {
    const dx = (x - world.pond.x) / world.pond.rx;
    const dy = (y - world.pond.y) / world.pond.ry;
    return dx * dx + dy * dy < 1;
  };
  const nearPond = (x, y) => {
    const dx = (x - world.pond.x) / (world.pond.rx + 70);
    const dy = (y - world.pond.y) / (world.pond.ry + 70);
    return dx * dx + dy * dy < 1;
  };
  const farFromSpawn = (x, y) => Math.hypot(x - 1200, y - 900) > 260;

  // Forest clusters: pick cluster centres, then scatter trees inside them.
  const clusters = [];
  for (let i = 0; i < 9; i++) {
    clusters.push({ x: 150 + rng() * (WORLD_W - 300), y: 150 + rng() * (WORLD_H - 300) });
  }
  for (const c of clusters) {
    const n = 6 + Math.floor(rng() * 7);
    for (let i = 0; i < n; i++) {
      const x = clamp(c.x + (rng() - 0.5) * 420, 60, WORLD_W - 60);
      const y = clamp(c.y + (rng() - 0.5) * 340, 60, WORLD_H - 60);
      if (inPond(x, y) || nearPond(x, y) || !farFromSpawn(x, y)) continue;
      world.trees.push({
        x, y, hp: 3, maxHp: 3,
        kind: pick(rng, ['pine', 'pine', 'oak', 'birch']),
        sway: rng() * Math.PI * 2,
      });
    }
  }
  // Lone trees fill the gaps so the map never feels empty.
  for (let i = 0; i < 26; i++) {
    const x = 80 + rng() * (WORLD_W - 160);
    const y = 80 + rng() * (WORLD_H - 160);
    if (inPond(x, y) || nearPond(x, y) || !farFromSpawn(x, y)) continue;
    world.trees.push({ x, y, hp: 3, maxHp: 3, kind: pick(rng, ['pine', 'oak', 'birch']), sway: rng() * Math.PI * 2 });
  }
  // Rocks: grey boulders, mineable for stone.
  for (let i = 0; i < 22; i++) {
    const x = 80 + rng() * (WORLD_W - 160);
    const y = 80 + rng() * (WORLD_H - 160);
    if (inPond(x, y) || !farFromSpawn(x, y)) continue;
    world.rocks.push({ x, y, hp: 4, maxHp: 4, r: 20 + rng() * 14 });
  }
  // Berry bushes: food. They regrow after being picked.
  for (let i = 0; i < 16; i++) {
    const x = 80 + rng() * (WORLD_W - 160);
    const y = 80 + rng() * (WORLD_H - 160);
    if (inPond(x, y) || !farFromSpawn(x, y)) continue;
    world.bushes.push({ x, y, berries: 3, regrow: 0 });
  }
  // Fibre tufts: tall grass, the raw material for torches.
  for (let i = 0; i < 24; i++) {
    const x = 80 + rng() * (WORLD_W - 160);
    const y = 80 + rng() * (WORLD_H - 160);
    if (inPond(x, y) || !farFromSpawn(x, y)) continue;
    world.tufts.push({ x, y, amount: 2 });
  }
  // Ember flowers: pure decoration, they glow faintly at night.
  for (let i = 0; i < 40; i++) {
    const x = 60 + rng() * (WORLD_W - 120);
    const y = 60 + rng() * (WORLD_H - 120);
    if (inPond(x, y)) continue;
    world.flowers.push({ x, y, hue: pick(rng, ['#e2703a', '#d9a441', '#c65b7c']) });
  }
  return world;
}

// Ground detail that never changes: grass blades and pebbles from the hash.
export function groundSpeckle(x, y) {
  return hash2(Math.floor(x / 46), Math.floor(y / 46));
}

// Advance the clock; returns true on a new day.
export function tickClock(G, dt) {
  const prev = G.time;
  G.time += dt / DAY_LENGTH_S;
  if (G.time >= 1) {
    G.time -= 1;
    G.day += 1;
    return true;
  }
  return prev > 0.58 && G.time <= 0.58 ? 'dusk' : false;
}

// Drifting ash and embers, thicker near fires at night.
export function spawnWeather(G, dt) {
  G.weatherAcc = (G.weatherAcc || 0) + dt;
  const interval = isNight(G.time) ? 0.05 : 0.11;
  while (G.weatherAcc > interval) {
    G.weatherAcc -= interval;
    const cam = G.camera;
    G.particles.push({
      kind: Math.random() < 0.25 ? 'ember' : 'ash',
      x: cam.x + Math.random() * 1280,
      y: cam.y - 10,
      vx: (Math.random() - 0.5) * 22 - 8,
      vy: 26 + Math.random() * 42,
      life: 3 + Math.random() * 3,
      size: 1.5 + Math.random() * 2.5,
    });
    if (G.particles.length > 260) G.particles.splice(0, G.particles.length - 260);
  }
}

export function tickParticles(G, dt) {
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const p = G.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) G.particles.splice(i, 1);
  }
  for (let i = G.floats.length - 1; i >= 0; i--) {
    const f = G.floats[i];
    f.y -= 26 * dt;
    f.life -= dt;
    if (f.life <= 0) G.floats.splice(i, 1);
  }
}
