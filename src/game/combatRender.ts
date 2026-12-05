// Browser-only cosmetic painter. All combat clocks and collisions live in sim.ts.
import { C, SUB, type SimState } from './sim';

let palette: { quick: string; charged: string; core: string; shade: string } | undefined;
function colors() {
  if (!palette) {
    const css = getComputedStyle(document.documentElement);
    palette = { quick: css.getPropertyValue('--stage-ready').trim(), charged: css.getPropertyValue('--stage-charge').trim(), core: css.getPropertyValue('--stage-core').trim(), shade: css.getPropertyValue('--stage-outline').trim() };
  }
  return palette;
}

export function drawPlayerCombat(ctx: CanvasRenderingContext2D, s: SimState, reduced: boolean) {
  const c = colors();
  ctx.save();
  for (const shot of s.playerShots) {
    ctx.save();
    ctx.translate(Math.round(shot.x / SUB), Math.round(shot.y / SUB));
    ctx.rotate(Math.atan2(shot.vy, shot.vx));
    ctx.fillStyle = shot.charged ? c.charged : c.quick;
    const pulse = reduced ? 0 : s.frame % 4;
    ctx.globalAlpha = .25;
    ctx.fillRect(shot.charged ? -38 : -20, shot.charged ? -12 : -5, shot.charged ? 52 : 27, shot.charged ? 24 : 10);
    ctx.globalAlpha = 1;
    ctx.fillRect(shot.charged ? -24 : -9, shot.charged ? -7 : -2, shot.charged ? 34 : 15, shot.charged ? 14 : 4);
    ctx.fillStyle = c.core;
    ctx.fillRect(shot.charged ? -18 : -4, shot.charged ? -3 : -1, shot.charged ? 30 : 10, shot.charged ? 6 : 2);
    if (shot.charged) {
      ctx.fillStyle = c.charged;
      ctx.fillRect(-10 - pulse, -11, 13, 2); ctx.fillRect(-10 + pulse, 9, 13, 2);
      ctx.fillRect(11, -4, 3, 8);
    }
    ctx.restore();
  }
  const p = s.player;
  if (p.charge > 4 && s.deadTimer === 0) {
    const ratio = p.charge / C.chargeFrames;
    const x = p.x / SUB + 5, y = p.y / SUB + 9;
    ctx.strokeStyle = ratio === 1 ? c.charged : c.quick;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 15 + (reduced ? 0 : Math.sin(s.frame / 3) * 2), -Math.PI / 2, -Math.PI / 2 + ratio * Math.PI * 2); ctx.stroke();
    ctx.fillStyle = ratio === 1 ? c.charged : c.quick;
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + (reduced ? 0 : s.frame / 12);
      const radius = 25 - ratio * 14;
      ctx.fillRect(Math.round(x + Math.cos(a) * radius), Math.round(y + Math.sin(a) * radius), 2, 2);
    }
    ctx.fillStyle = c.core;
    ctx.fillRect(Math.round(x + p.attackDirX * 10 - 2), Math.round(y + p.attackDirY * 10 - 2), 4, 4);
  }
  ctx.restore();
}

export function drawFinisherMeter(ctx: CanvasRenderingContext2D, s: SimState, width: number) {
  if (s.deadTimer > 0) return;
  const c = colors(), p = s.player;
  const x = width / 2 - 22;
  ctx.save();
  ctx.fillStyle = c.shade; ctx.fillRect(x - 1, 35, 46, 6);
  ctx.fillStyle = p.finisherCooldown > 0 ? c.quick : c.charged;
  const ratio = p.finisherCooldown > 0 ? 1 - p.finisherCooldown / C.finisherCooldown : p.charge > 0 ? p.charge / C.chargeFrames : 1;
  ctx.fillRect(x, 36, Math.floor(44 * ratio), 4);
  ctx.restore();
}