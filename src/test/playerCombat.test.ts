import { describe, expect, it } from 'vitest';
import { IN_ATTACK, IN_JUMP, IN_RIGHT } from '../game/input';
import { C, createSim, step, hashState, SUB, EV_BOMB, EV_CHARGE_READY, EV_FINISHER, type Enemy } from '../game/sim';
import { type Level } from '../game/level';
import { replay } from '../game/recorder';
import { damageBoss, createBoss } from '../game/boss';

const arena: Level = { id: 'ranged', name: 'اختبار', theme: 'factory', width: 50, height: 18,
  tiles: Array.from({ length: 18 }, (_, y) => (y >= 15 ? '#' : '.').repeat(50)), startX: 2, startY: 14, signs: [], enemies: [] };
function enemy(x: number): Enemy {
  return { kind: 'brute', state: 'recover', x: x * SUB, y: 214 * SUB, w: 24, h: 26, minX: x * SUB, maxX: x * SUB,
    baseY: 240 * SUB, facing: -1, timer: -1000, cooldown: 500, aimX: 0, aimY: 0 };
}
function advance(s: ReturnType<typeof createSim>, count: number, input = 0, level = arena) {
  for (let i = 0; i < count; i++) step(level, s, input);
}
describe('quick shot and charged finisher', () => {
  it('fires a quick projectile immediately, without slowing the player', () => {
    const a = createSim(arena), b = createSim(arena);
    step(arena, a, IN_RIGHT | IN_ATTACK); step(arena, b, IN_RIGHT);
    expect(a.playerShots).toHaveLength(1); expect(a.playerShots[0]?.charged).toBe(false);
    expect(a.player.vx).toBe(b.player.vx);
  });
  it('requires two ranged hits on a brute', () => {
    const s = createSim(arena), e = enemy(150); s.enemies = [e];
    step(arena, s, IN_ATTACK); advance(s, 24);
    expect(e.hp).toBe(1); expect(e.state).not.toBe('dead');
    step(arena, s, IN_ATTACK); advance(s, 24);
    expect(e.state).toBe('dead'); expect(s.kills).toBe(1);
  });
  it('charges for 30 steps, signals readiness once, and launches only on release', () => {
    const s = createSim(arena); advance(s, 29, IN_ATTACK);
    expect(s.player.charge).toBe(29); expect(s.events & EV_CHARGE_READY).toBe(0);
    step(arena, s, IN_ATTACK); expect(s.events & EV_CHARGE_READY).toBe(EV_CHARGE_READY);
    step(arena, s, IN_ATTACK); expect(s.events & EV_CHARGE_READY).toBe(0);
    expect(s.playerShots.some(shot => shot.charged)).toBe(false);
    step(arena, s, 0); expect(s.events & EV_FINISHER).toBe(EV_FINISHER);
    expect(s.playerShots.some(shot => shot.charged)).toBe(true);
  });
  it('does not turn an early release into a finisher', () => {
    const s = createSim(arena); advance(s, 29, IN_ATTACK); step(arena, s, 0);
    expect(s.events & EV_FINISHER).toBe(0); expect(s.player.charge).toBe(0);
  });
  it('pierces multiple ordinary enemies and kills each instantly', () => {
    const s = createSim(arena); const a = enemy(180), b = enemy(230); s.enemies = [a, b];
    advance(s, 30, IN_ATTACK); step(arena, s, 0); advance(s, 28);
    expect(a.state).toBe('dead'); expect(b.state).toBe('dead'); expect(s.kills).toBe(2);
  });
  it('has a 180-step cooldown that cannot be bypassed by holding the button', () => {
    const s = createSim(arena); advance(s, 30, IN_ATTACK); step(arena, s, 0);
    expect(s.player.finisherCooldown).toBe(180);
    advance(s, 179, IN_ATTACK); expect(s.player.charge).toBe(0); expect(s.player.finisherCooldown).toBe(1);
    step(arena, s, IN_ATTACK); expect(s.player.finisherCooldown).toBe(0); expect(s.player.charge).toBe(1);
  });
  it('deals four boss damage and interrupts its current attack instead of instantly killing it', () => {
    const b = createBoss({ left: 16, right: 464, floor: 240 }); b.phase = 'rush';
    damageBoss(b, 4, true); expect(b.hp).toBe(8); expect(b.phase).toBe('recover'); expect(b.timer).toBe(90);
  });
  it('sweeps the charged projectile against walls, preventing hits behind terrain', () => {
    const s = createSim(arena), e = enemy(200); s.enemies = [e];
    const level = { ...arena, tiles: arena.tiles.map((row, y) => y < 15 ? row.slice(0, 9) + '#' + row.slice(10) : row) };
    advance(s, 30, IN_ATTACK, level); step(level, s, 0); advance(s, 30, 0, level);
    expect(e.state).not.toBe('dead'); expect(e.hp).toBeUndefined(); expect(s.playerShots).toHaveLength(0);
  });
  it('breaks enemy projectiles from a distance', () => {
    const s = createSim(arena); s.shots = [{ x: 130 * SUB, y: 231 * SUB, vx: 0, vy: 0, life: 100 }];
    step(arena, s, IN_ATTACK); advance(s, 18);
    expect(s.shots).toHaveLength(0); expect(s.deaths).toBe(0);
  });
  it('clears charge and player shots on death and includes charge in the replay hash', () => {
    const s = createSim(arena), before = hashState(s); s.player.charge = 12;
    expect(hashState(s)).not.toBe(before);
    s.deadTimer = 1; step(arena, s, 0); expect(s.player.charge).toBe(0); expect(s.playerShots).toHaveLength(0);
  });
  it('reproduces quick shots and finishers exactly from the same input stream', () => {
    const frames = [...Array<number>(30).fill(IN_ATTACK), ...Array<number>(80).fill(IN_RIGHT), ...Array<number>(30).fill(IN_ATTACK), 0];
    expect(hashState(replay(arena, frames))).toBe(hashState(replay(arena, frames)));
    const s = replay(arena, frames); expect(s.player.finisherCooldown).toBe(70);
  });
});

describe('single-jump rhythm', () => {
  it('crosses a four-tile gap with a single jump, without dash or double jump', () => {
    const level = { ...arena, tiles: arena.tiles.map((row, y) => y === 17 ? row.slice(0, 10) + '^^^^' + row.slice(14) : y >= 15 ? row.slice(0, 10) + '....' + row.slice(14) : row) };
    const s = createSim(level); advance(s, 46, IN_RIGHT, level);
    let doubles = 0;
    for (let i = 0; i < 50; i++) { step(level, s, IN_RIGHT | (i < 22 ? IN_JUMP : 0)); if (s.events & EV_BOMB) doubles++; }
    expect(s.deaths).toBe(0); expect(s.player.x / SUB).toBeGreaterThan(14 * 16); expect(doubles).toBe(0);
  });
});