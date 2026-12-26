export type VfxParticleKind = 'spark' | 'smoke' | 'fire' | 'dust' | 'debris' | 'loot' | 'shimmer';

interface VfxParticle {
  active: boolean;
  kind: VfxParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  age: number;
  duration: number;
  size: number;
  drag: number;
  gravity: number;
}

interface VfxRing {
  active: boolean;
  x: number;
  y: number;
  color: number;
  age: number;
  duration: number;
  startRadius: number;
  maxRadius: number;
  lineWidth: number;
}

interface VfxSlash {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  color: number;
  age: number;
  duration: number;
  radius: number;
}

/**
 * Zero-GC fixed-capacity object pool for 2.5D combat, building destruction,
 * smoke/fire, dust, loot sparkles, expanding shockwaves, and mandible slash arcs.
 */
export class VfxPool {
  readonly particles: VfxParticle[];
  readonly rings: VfxRing[];
  readonly slashes: VfxSlash[];
  private pCursor = 0;
  private rCursor = 0;
  private sCursor = 0;

  constructor(maxParticles = 320, maxRings = 44, maxSlashes = 48) {
    this.particles = Array.from({ length: maxParticles }, () => ({
      active: false,
      kind: 'spark',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      color: 0xffffff,
      age: 0,
      duration: 0.3,
      size: 2,
      drag: 0.94,
      gravity: 0,
    }));
    this.rings = Array.from({ length: maxRings }, () => ({
      active: false,
      x: 0,
      y: 0,
      color: 0xffffff,
      age: 0,
      duration: 0.4,
      startRadius: 4,
      maxRadius: 24,
      lineWidth: 2,
    }));
    this.slashes = Array.from({ length: maxSlashes }, () => ({
      active: false,
      x: 0,
      y: 0,
      angle: 0,
      color: 0xfef08a,
      age: 0,
      duration: 0.2,
      radius: 14,
    }));
  }

  clear(): void {
    for (let i = 0; i < this.particles.length; i++) this.particles[i].active = false;
    for (let i = 0; i < this.rings.length; i++) this.rings[i].active = false;
    for (let i = 0; i < this.slashes.length; i++) this.slashes[i].active = false;
  }

  spawnParticle(
    kind: VfxParticleKind,
    x: number,
    y: number,
    vx: number,
    vy: number,
    color: number,
    duration: number,
    size: number,
    drag = 0.92,
    gravity = 0,
  ): void {
    const p = this.particles[this.pCursor];
    this.pCursor = (this.pCursor + 1) % this.particles.length;
    p.active = true;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.color = color;
    p.age = 0;
    p.duration = duration;
    p.size = size;
    p.drag = drag;
    p.gravity = gravity;
  }

  spawnRing(x: number, y: number, color: number, startRadius: number, maxRadius: number, duration: number, lineWidth = 2.4): void {
    const r = this.rings[this.rCursor];
    this.rCursor = (this.rCursor + 1) % this.rings.length;
    r.active = true;
    r.x = x;
    r.y = y;
    r.color = color;
    r.age = 0;
    r.duration = duration;
    r.startRadius = startRadius;
    r.maxRadius = maxRadius;
    r.lineWidth = lineWidth;
  }

  spawnSlash(x: number, y: number, angle: number, color: number, radius = 16, duration = 0.2): void {
    const s = this.slashes[this.sCursor];
    this.sCursor = (this.sCursor + 1) % this.slashes.length;
    s.active = true;
    s.x = x;
    s.y = y;
    s.angle = angle;
    s.color = color;
    s.age = 0;
    s.duration = duration;
    s.radius = radius;
  }

  emitHitBurst(x: number, y: number, color: number, intensity = 1): void {
    const count = Math.min(10, Math.round(5 * intensity));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (42 + Math.random() * 92) * intensity;
      this.spawnParticle('spark', x, y, Math.cos(a) * spd, Math.sin(a) * spd, color, 0.22 + Math.random() * 0.16, 2.2 + Math.random() * 2, 0.9);
    }
    this.spawnRing(x, y, color, 4, 16 * intensity, 0.28, 1.8);
  }

  emitExplosion(x: number, y: number, radius: number, primaryColor = 0xf97316, accentColor = 0xfef08a): void {
    this.spawnRing(x, y, accentColor, 8, radius * 1.15, 0.45, 4.2);
    this.spawnRing(x, y, primaryColor, 4, radius * 0.85, 0.6, 3.0);
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * 115;
      this.spawnParticle('fire', x, y, Math.cos(a) * spd, Math.sin(a) * spd, i % 2 === 0 ? primaryColor : accentColor, 0.34 + Math.random() * 0.22, 4 + Math.random() * 4.5, 0.91, -18);
    }
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 18 + Math.random() * 68;
      this.spawnParticle('smoke', x + Math.cos(a) * 6, y + Math.sin(a) * 6, Math.cos(a) * spd * 0.4, -22 - Math.random() * 26, 0x3b3530, 0.75 + Math.random() * 0.55, 6 + Math.random() * 5.5, 0.95, -14);
    }
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 48 + Math.random() * 120;
      this.spawnParticle('debris', x, y, Math.cos(a) * spd, Math.sin(a) * spd - 35, i % 3 === 0 ? 0x785a42 : 0x443528, 0.55 + Math.random() * 0.35, 3 + Math.random() * 2.5, 0.93, 180);
    }
  }

  emitDeathPoof(x: number, y: number, color: number): void {
    this.spawnRing(x, y, color, 3, 18, 0.36, 1.6);
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 20 + Math.random() * 55;
      this.spawnParticle('dust', x, y, Math.cos(a) * spd, Math.sin(a) * spd - 10, i < 3 ? color : 0x574c41, 0.38 + Math.random() * 0.2, 3.2 + Math.random() * 2, 0.92, 20);
    }
    // Brief loot glint
    this.spawnParticle('loot', x, y - 4, (Math.random() - 0.5) * 18, -32, 0xfde047, 0.52, 2.8, 0.95, -10);
  }

  updateAndDraw(
    g: Phaser.GameObjects.Graphics,
    dt: number,
    viewX: number,
    viewY: number,
    viewW: number,
    viewH: number,
  ): void {
    const pad = 96;
    const minX = viewX - pad;
    const maxX = viewX + viewW + pad;
    const minY = viewY - pad;
    const maxY = viewY + viewH + pad;

    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.duration) {
        r.active = false;
        continue;
      }
      if (r.x < minX || r.x > maxX || r.y < minY || r.y > maxY) continue;
      const t = r.age / r.duration;
      const alpha = (1 - t) * 0.9;
      g.lineStyle(Math.max(0.6, r.lineWidth * (1 - t * 0.7)), r.color, alpha);
      g.strokeCircle(r.x, r.y, r.startRadius + (r.maxRadius - r.startRadius) * t);
    }

    for (let i = 0; i < this.slashes.length; i++) {
      const s = this.slashes[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.duration) {
        s.active = false;
        continue;
      }
      if (s.x < minX || s.x > maxX || s.y < minY || s.y > maxY) continue;
      const t = s.age / s.duration;
      const alpha = (1 - t) * 0.92;
      g.lineStyle(3.2 * (1 - t * 0.65), s.color, alpha);
      g.beginPath();
      g.arc(s.x, s.y, s.radius + t * 5, s.angle - 0.85, s.angle + 0.85);
      g.strokePath();
    }

    const dragFactor = Math.min(1, dt * 60);
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.duration) {
        p.active = false;
        continue;
      }
      const dPow = Math.pow(p.drag, dragFactor);
      p.vx *= dPow;
      p.vy *= dPow;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;

      const t = p.age / p.duration;
      if (p.kind === 'smoke') {
        const a = (1 - t) * 0.42;
        g.fillStyle(p.color, a);
        g.fillCircle(p.x, p.y, p.size * (0.8 + t * 0.95));
      } else if (p.kind === 'debris') {
        const a = Math.max(0, 1 - t * 1.05);
        g.fillStyle(p.color, a);
        const s = p.size * (1 - t * 0.35);
        g.fillRect(p.x - s * 0.5, p.y - s * 0.5, s, s * 0.78);
      } else if (p.kind === 'fire') {
        const a = (1 - t) * 0.88;
        g.fillStyle(p.color, a);
        g.fillCircle(p.x, p.y, Math.max(0.8, p.size * (1 - t * 0.55)));
      } else if (p.kind === 'loot') {
        const a = Math.sin(t * Math.PI);
        g.fillStyle(p.color, a * 0.95);
        g.fillCircle(p.x, p.y, p.size * (0.7 + a * 0.55));
      } else {
        const a = 1 - t;
        g.fillStyle(p.color, a);
        g.fillCircle(p.x, p.y, Math.max(0.6, p.size * (1 - t * 0.4)));
      }
    }
  }
}
