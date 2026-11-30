// main.js — Ashenvale: boot, the game loop, the camera and the state
// machine. One job: own the top-level state and call the other modules.

import { clamp, dist } from './utils.js';
import { buildWorld, tickClock, spawnWeather, tickParticles, isNight } from './world.js';
import { createInput } from './input.js';
import { createPlayer, tickPlayer, swingAt, gatherNearest, eatBerry, eatRoast } from './player.js';
import { spawnWolves, tickWolves, createWolf } from './creatures.js';
import { craft, cookNearFire, RECIPES } from './craft.js';
import { render } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const VW = 1280;
const VH = 800;

export function createGame(canvas) {
  const G = {
    canvas,
    ctx: canvas.getContext('2d'),
    state: 'title', // title | play | over
    paused: false,
    elapsed: 0,
    time: 0.08, // morning of day 1
    day: 1,
    world: buildWorld(1337),
    player: createPlayer(1200, 900),
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0, roast: 0 },
    buildings: [],
    wolves: [],
    particles: [],
    floats: [],
    camera: { x: 1200 - VW / 2, y: 900 - VH / 2 },
    score: { days: 0, crafted: 0, wolvesRepelled: 0, gathered: 0 },
    toast: '',
    toastAt: -99,
    shake: 0,
    blink: true,
    wolfAcc: 0,
    weatherAcc: 0,
    input: createInput(canvas),
    wasNight: false,
  };
  return G;
}

function updateCamera(G) {
  const p = G.player;
  const tx = clamp(p.x - VW / 2, 0, 2400 - VW);
  const ty = clamp(p.y - VH / 2, 0, 1800 - VH);
  G.camera.x += (tx - G.camera.x) * 0.12;
  G.camera.y += (ty - G.camera.y) * 0.12;
}

function screenToWorld(G) {
  const m = G.input.mouse;
  return { x: G.camera.x + m.x, y: G.camera.y + m.y };
}

function handleKeys(G) {
  const input = G.input;
  if (input.consumePressed('enter')) {
    if (G.state === 'title') startGame(G);
  }
  if (input.consumePressed('r')) {
    if (G.state === 'over') restart(G);
  }
  if (input.consumePressed('p')) {
    if (G.state === 'play') G.paused = !G.paused;
  }
  if (input.consumePressed('m')) {
    setMuted(!isMuted());
    G.toast = isMuted() ? 'Sound off' : 'Sound on';
    G.toastAt = G.elapsed;
  }
  if (G.state !== 'play' || G.paused) return;
  if (input.consumePressed('e')) gatherNearest(G);
  if (input.consumePressed('f')) eatBerry(G);
  if (input.consumePressed('g')) eatRoast(G);
  if (input.consumePressed('c')) cookNearFire(G);
  if (input.consumePressed('q')) {
    const p = G.player;
    if (p.torch) {
      p.torch = false;
      G.toast = 'Torch doused';
      G.toastAt = G.elapsed;
    } else {
      G.toast = 'No torch — craft one with [2]';
      G.toastAt = G.elapsed;
    }
  }
  for (const r of RECIPES) {
    if (input.consumePressed(r.key)) {
      if (r.id === 'fire' || r.id === 'wall') {
        const w = screenToWorld(G);
        craft(G, r.id, w.x, w.y);
      } else {
        craft(G, r.id);
      }
    }
  }
}

function handleMouse(G) {
  const input = G.input;
  if (G.state === 'title') {
    if (input.consumeClick()) startGame(G);
    return;
  }
  if (G.state !== 'play' || G.paused) return;
  if (input.consumeClick()) {
    const w = screenToWorld(G);
    swingAt(G, w.x, w.y);
  }
  // Hold-to-swing: keep working the same spot while the button is held.
  if (input.mouse.down && G.player.swing <= 0) {
    const w = screenToWorld(G);
    if (dist(w.x, w.y, G.player.x, G.player.y) < 200) swingAt(G, w.x, w.y);
  }
}

function startGame(G) {
  G.state = 'play';
  G.toast = 'Gather wood and stone — craft a campfire [1] before night';
  G.toastAt = G.elapsed;
}

function restart(G) {
  const fresh = createGame(G.canvas);
  // Keep the same canvas and input listeners: copy the fresh state over.
  for (const k of Object.keys(fresh)) {
    if (k !== 'canvas' && k !== 'ctx' && k !== 'input') G[k] = fresh[k];
  }
  G.state = 'play';
}

function tick(G, dt) {
  G.elapsed += dt;
  G.blink = Math.floor(G.elapsed * 1.6) % 2 === 0;
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 26);
  handleKeys(G);
  handleMouse(G);
  if (G.state !== 'play' || G.paused) {
    // The title screen still drifts the camera over the world.
    if (G.state === 'title') {
      G.camera.x = 560 + Math.sin(G.elapsed * 0.05) * 320;
      G.camera.y = 420 + Math.cos(G.elapsed * 0.04) * 200;
      tickParticles(G, dt);
    }
    return;
  }

  const dayRolled = tickClock(G, dt);
  if (dayRolled === true) {
    G.score.days += 1;
    G.toast = `Day ${G.day} — you survived the night!`;
    G.toastAt = G.elapsed;
    sfx.dawn();
  } else if (dayRolled === 'dusk') {
    G.toast = 'Dusk — finish building, night is coming';
    G.toastAt = G.elapsed;
    sfx.dusk();
  }
  const night = isNight(G.time);
  if (night && !G.wasNight) {
    G.toast = 'Night falls — wolves hunt in the dark. Stay in the firelight.';
    G.toastAt = G.elapsed;
  }
  G.wasNight = night;

  tickPlayer(G, dt, G.input);
  spawnWolves(G, dt);
  tickWolves(G, dt);
  spawnWeather(G, dt);
  tickParticles(G, dt);
  updateCamera(G);

  // A campfire slowly heals a survivor standing in its warmth.
  for (const b of G.buildings) {
    if (b.type === 'fire' && b.lit && dist(G.player.x, G.player.y, b.x, b.y) < 130) {
      G.player.hp = clamp(G.player.hp + dt * 1.5, 0, G.player.maxHp);
    }
  }
}

function loop(G, last) {
  const now = performance.now();
  const dt = clamp((now - last) / 1000, 0, 0.05);
  tick(G, dt);
  render(G);
  G.input.endFrame();
  requestAnimationFrame((t) => loop(G, t));
}

// Self-test used by the playtest script: exercises the loop without a
// browser, returns one line per check. Runs against the live game object.
export function selfTest(G) {
  const out = [];
  const check = (name, ok, detail) => out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  check('world trees', G.world.trees.length > 40, `${G.world.trees.length} trees`);
  check('world rocks', G.world.rocks.length >= 15, `${G.world.rocks.length} rocks`);
  check('world bushes', G.world.bushes.length >= 10, `${G.world.bushes.length} bushes`);
  check('pond', G.world.pond.rx > 100, `rx=${G.world.pond.rx}`);
  const p = G.player;
  check('player spawn', p.x === 1200 && p.y === 900, `(${p.x},${p.y})`);
  // Chop a tree programmatically: put the player next to one and swing.
  const tree = G.world.trees.find((t) => t.hp > 0);
  const before = G.inv.wood;
  p.x = tree.x + 40;
  p.y = tree.y;
  p.swing = 0;
  for (let i = 0; i < 3; i++) { p.swing = 0; swingAt(G, tree.x, tree.y); }
  check('chop yields wood', G.inv.wood > before, `wood ${before} -> ${G.inv.wood}`);
  // Craft a campfire from gifted resources.
  G.inv.wood += 10;
  G.inv.stone += 10;
  const firesBefore = G.buildings.length;
  const ok = craft(G, 'fire', p.x + 40, p.y + 30);
  check('craft campfire', ok && G.buildings.length === firesBefore + 1, `buildings=${G.buildings.length}`);
  // Wolves spawn at night and flee firelight.
  G.time = 0.75;
  spawnWolves(G, 3);
  check('wolves spawn at night', G.wolves.length > 0, `${G.wolves.length} wolves`);
  // Eating restores hunger.
  G.inv.berry = 2;
  p.hunger = 40;
  eatBerry(G);
  check('eat berry restores hunger', p.hunger === 65, `hunger=${p.hunger}`);
  // Day counter and clock.
  check('night detected', isNight(0.75) === true, `time=0.75`);
  check('day detected', isNight(0.25) === false, `time=0.25`);
  return out.join('\n');
}

export function boot() {
  const canvas = document.getElementById('game');
  const G = createGame(canvas);

  // Debug hook for the maker's own playtest script: stage scenes and
  // drive the game without touching the shipped controls. It changes
  // nothing about how the game plays for a real player.
  window.__ashenvale = {
    G,
    start: () => startGame(G),
    setTime: (t) => { G.time = t; },
    setDay: (d) => { G.day = d; },
    give: (item, n) => { G.inv[item] = (G.inv[item] || 0) + n; },
    teleport: (x, y) => { G.player.x = x; G.player.y = y; updateCamera(G); G.camera.x = clamp(x - VW / 2, 0, 2400 - VW); G.camera.y = clamp(y - VH / 2, 0, 1800 - VH); },
    spawnWolf: (x, y) => { G.wolves.push(createWolf(x, y)); },
    craft: (id, x, y) => craft(G, id, x, y),
    cook: () => cookNearFire(G),
    setStats: (hp, hunger) => { G.player.hp = hp; G.player.hunger = hunger; },
    selfTest: () => selfTest(G),
    // Step the simulation by hand: headless Chrome throttles
    // requestAnimationFrame, so the playtest drives time this way
    // instead of waiting on wall-clock frames. Same tick + render.
    step: (dt) => { tick(G, dt); render(G); G.input.endFrame(); },
    state: () => ({
      state: G.state, day: G.day, time: +G.time.toFixed(3),
      hp: Math.round(G.player.hp), hunger: Math.round(G.player.hunger),
      inv: { ...G.inv }, wolves: G.wolves.filter((w) => !w.dead).length,
      buildings: G.buildings.length, player: { x: Math.round(G.player.x), y: Math.round(G.player.y) },
    }),
  };

  requestAnimationFrame((t) => loop(G, t));
  return G;
}

boot();
