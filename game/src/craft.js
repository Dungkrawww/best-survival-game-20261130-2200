// craft.js — recipes and buildings: campfire, torch, wall and axe.
// One job: know what each craft costs, and place what the player builds.

import { dist } from './utils.js';
import { addFloat } from './player.js';
import { sfx } from './audio.js';

export const RECIPES = [
  { key: '1', id: 'fire', name: 'Campfire', cost: { wood: 5, stone: 3 }, desc: 'Light + safety. Wolves keep away. Cook meat nearby with C.' },
  { key: '2', id: 'torch', name: 'Torch', cost: { wood: 2, fiber: 1 }, desc: 'Portable light. Toggle with Q. Wolves hesitate near it.' },
  { key: '3', id: 'wall', name: 'Wooden wall', cost: { wood: 4 }, desc: 'Blocks wolves. Placed where you click, within reach.' },
  { key: '4', id: 'axe', name: 'Stone axe', cost: { wood: 3, stone: 2 }, desc: 'Chop and mine twice as fast. Hits wolves twice as hard.' },
];

export function canAfford(G, recipe) {
  for (const [item, n] of Object.entries(recipe.cost)) {
    if ((G.inv[item] || 0) < n) return false;
  }
  return true;
}

export function payCost(G, recipe) {
  for (const [item, n] of Object.entries(recipe.cost)) G.inv[item] -= n;
}

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id);
}

function litFireCount(G) {
  return G.buildings.filter((b) => b.type === 'fire' && b.lit).length;
}

// Craft by recipe id. Campfire and wall are placed at (wx, wy);
// torch and axe apply to the player at once.
export function craft(G, id, wx, wy) {
  const r = recipeById(id);
  if (!r) return false;
  if (!canAfford(G, r)) {
    sfx.denied();
    const missing = Object.entries(r.cost)
      .filter(([item, n]) => (G.inv[item] || 0) < n)
      .map(([item, n]) => `${n - (G.inv[item] || 0)} more ${item}`)
      .join(', ');
    G.toast = `Need ${missing} for ${r.name}`;
    G.toastAt = G.elapsed;
    return false;
  }
  const p = G.player;
  if (id === 'axe') {
    if (p.hasAxe) { sfx.denied(); G.toast = 'You already carry the stone axe'; G.toastAt = G.elapsed; return false; }
    payCost(G, r);
    p.hasAxe = true;
    G.score.crafted += 1;
    addFloat(G, p.x, p.y - 30, 'Stone axe crafted!', '#ffd27a');
    sfx.craft();
    return true;
  }
  if (id === 'torch') {
    if (p.torch) { sfx.denied(); G.toast = 'Torch already lit — Q to douse it'; G.toastAt = G.elapsed; return false; }
    payCost(G, r);
    p.torch = true;
    G.score.crafted += 1;
    addFloat(G, p.x, p.y - 30, 'Torch lit!', '#ffd27a');
    sfx.craft();
    return true;
  }
  if (id === 'fire') {
    if (litFireCount(G) >= 4) { sfx.denied(); G.toast = 'Four campfires is plenty'; G.toastAt = G.elapsed; return false; }
    const x = wx !== undefined ? wx : p.x + p.face * 46;
    const y = wy !== undefined ? wy : p.y + 30;
    if (dist(x, y, p.x, p.y) > 150) { sfx.denied(); G.toast = 'Too far — build closer to yourself'; G.toastAt = G.elapsed; return false; }
    payCost(G, r);
    G.buildings.push({ type: 'fire', x, y, lit: true, born: G.elapsed });
    G.score.crafted += 1;
    addFloat(G, x, y - 26, 'Campfire lit!', '#ffb27a');
    sfx.fire();
    return true;
  }
  if (id === 'wall') {
    const x = wx !== undefined ? wx : p.x + p.face * 52;
    const y = wy !== undefined ? wy : p.y;
    if (dist(x, y, p.x, p.y) > 150) { sfx.denied(); G.toast = 'Too far — build closer to yourself'; G.toastAt = G.elapsed; return false; }
    payCost(G, r);
    G.buildings.push({ type: 'wall', x, y, hp: 40, born: G.elapsed });
    G.score.crafted += 1;
    addFloat(G, x, y - 26, 'Wall raised!', '#ffd27a');
    sfx.craft();
    return true;
  }
  return false;
}

// Cook every raw meat in the pack into roast meat, at a lit campfire.
export function cookNearFire(G) {
  const p = G.player;
  let near = false;
  for (const b of G.buildings) {
    if (b.type === 'fire' && b.lit && dist(p.x, p.y, b.x, b.y) < 150) { near = true; break; }
  }
  if (!near) { sfx.denied(); G.toast = 'Stand by a lit campfire to cook'; G.toastAt = G.elapsed; return false; }
  if ((G.inv.meat || 0) <= 0) { sfx.denied(); G.toast = 'No raw meat — wolves drop meat'; G.toastAt = G.elapsed; return false; }
  const n = G.inv.meat;
  G.inv.meat = 0;
  G.inv.roast = (G.inv.roast || 0) + n;
  addFloat(G, p.x, p.y - 30, `Cooked ${n} roast meat!`, '#ffb27a');
  sfx.fire();
  return true;
}
