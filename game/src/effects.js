// The visible traces a race leaves behind: skid marks that fade slowly,
// tyre smoke that blooms and clears, sparks where a car scrapes the barrier,
// and the speed lines that sell velocity at the top of the straight. All of
// it is pooled and capped, so a long race never grows the frame's cost.
export const MAX_SKIDS = 420;
export const MAX_SMOKE = 60;
export const MAX_SPARKS = 60;

export function createEffects() {
  return { skids: [], smoke: [], sparks: [] };
}

export function addSkid(fx, x, y, heading) {
  const marks = fx.skids;
  marks.push({ x, y, heading, life: 1 });
  if (marks.length > MAX_SKIDS) marks.splice(0, marks.length - MAX_SKIDS);
}

export function addSmoke(fx, x, y, random) {
  const puffs = fx.smoke;
  puffs.push({
    x: x + (random() - 0.5) * 14,
    y: y + (random() - 0.5) * 14,
    radius: 5 + random() * 4,
    life: 1,
  });
  if (puffs.length > MAX_SMOKE) puffs.splice(0, puffs.length - MAX_SMOKE);
}

export function addSparks(fx, x, y, angle, random) {
  for (let i = 0; i < 5; i += 1) {
    const sparks = fx.sparks;
    const spread = angle + (random() - 0.5) * 1.6;
    sparks.push({
      x, y,
      vx: Math.cos(spread) * (120 + random() * 160),
      vy: Math.sin(spread) * (120 + random() * 160),
      life: 1,
    });
    if (sparks.length > MAX_SPARKS) sparks.splice(0, sparks.length - MAX_SPARKS);
  }
}

export function stepEffects(fx, dt) {
  for (const mark of fx.skids) mark.life -= dt * 0.08;
  for (let i = fx.skids.length - 1; i >= 0; i -= 1) {
    if (fx.skids[i].life <= 0) fx.skids.splice(i, 1);
  }
  for (const puff of fx.smoke) {
    puff.life -= dt * 1.4;
    puff.radius += dt * 18;
  }
  for (let i = fx.smoke.length - 1; i >= 0; i -= 1) {
    if (fx.smoke[i].life <= 0) fx.smoke.splice(i, 1);
  }
  for (const spark of fx.sparks) {
    spark.life -= dt * 2.6;
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    spark.vx *= 1 - dt * 3;
    spark.vy *= 1 - dt * 3;
  }
  for (let i = fx.sparks.length - 1; i >= 0; i -= 1) {
    if (fx.sparks[i].life <= 0) fx.sparks.splice(i, 1);
  }
}
