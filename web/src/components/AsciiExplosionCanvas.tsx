import { useEffect, useRef } from 'react';

export interface ShatterRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface BitParticle {
  x: number;
  y: number;
  px1: number;
  py1: number;
  px2: number;
  py2: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  glyphIdx: number;
  size: number;
  hot: boolean;
  hero: boolean;
}

interface TearRibbon {
  x: number;
  y: number;
  vx: number;
  text: string;
}

const DECAY_GLYPHS = ['█', '▓', '▒', '░', '0', '1', '×', '+', '▪', '·'];
const BIT_GLYPHS = ['0', '1', '█', '▓', '▒', '░', '×', '+', '#', '%', '/', '\\', 'X', 'Δ'];
const SHOCK_GLYPHS = ['█', '▓', '▒', '░', '#', '*', '×', '0', '1'];

function isLightTheme(): boolean {
  if (typeof document === 'undefined') return false;
  const attr = document.documentElement.dataset.theme;
  if (attr === 'light') return true;
  if (attr === 'dark') return false;
  return window.matchMedia('(prefers-color-scheme: light)').matches;
}

function makeTearText(len: number): string {
  const chars = '01█▓▒░×+#/';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)]!;
  }
  return out;
}

function spawnExplosionParticles(rects: ShatterRect[], w: number, h: number): BitParticle[] {
  const cx = w / 2;
  const cy = h / 2;
  const particles: BitParticle[] = [];
  const rectBudget = 600;

  if (rects.length > 0) {
    const perRect = Math.max(30, Math.floor(rectBudget / rects.length));
    for (const r of rects) {
      if (r.width <= 0 || r.height <= 0) continue;
      for (let i = 0; i < perRect && particles.length < 660; i++) {
        const px = r.left + Math.random() * r.width;
        const py = r.top + Math.random() * r.height;
        const dx = px - cx;
        const dy = py - cy;
        const dist = Math.max(20, Math.hypot(dx, dy));
        const hero = Math.random() < 0.18;
        const blast = (hero ? 8 : 4.5) + Math.random() * 14;
        const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.72;

        particles.push({
          x: px,
          y: py,
          px1: px,
          py1: py,
          px2: px,
          py2: py,
          vx: Math.cos(angle) * blast + (dx / dist) * 3.2,
          vy: Math.sin(angle) * blast - 1.4 + (Math.random() - 0.5) * 3.5,
          life: 0,
          maxLife: (hero ? 82 : 65) + Math.random() * 58,
          glyphIdx: Math.floor(Math.random() * BIT_GLYPHS.length),
          size: hero ? 16 + Math.floor(Math.random() * 7) : 10 + Math.floor(Math.random() * 6),
          hot: Math.random() < 0.5,
          hero,
        });
      }
    }
  }

  while (particles.length < 880) {
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.random() * 54;
    const hero = Math.random() < 0.2;
    const speed = (hero ? 9 : 3.5) + Math.random() * 17;
    const px = cx + Math.cos(angle) * radius;
    const py = cy + Math.sin(angle) * radius;
    particles.push({
      x: px,
      y: py,
      px1: px,
      py1: py,
      px2: px,
      py2: py,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0,
      maxLife: (hero ? 84 : 62) + Math.random() * 60,
      glyphIdx: Math.floor(Math.random() * BIT_GLYPHS.length),
      size: hero ? 16 + Math.floor(Math.random() * 8) : 10 + Math.floor(Math.random() * 6),
      hot: Math.random() < 0.55,
      hero,
    });
  }

  return particles;
}

function spawnTearRibbons(rects: ShatterRect[]): TearRibbon[] {
  const ribbons: TearRibbon[] = [];
  for (const r of rects) {
    if (r.width <= 0 || r.height <= 0) continue;
    const count = Math.min(4, Math.max(1, Math.floor(r.height / 42)));
    for (let i = 0; i < count; i++) {
      ribbons.push({
        x: r.left + r.width * 0.5,
        y: r.top + (r.height * (i + 0.5)) / count,
        vx: (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 18),
        text: makeTearText(10 + Math.floor(Math.random() * 12)),
      });
    }
  }
  return ribbons;
}

function particleColor(ratio: number, alpha: number, hot: boolean, isLight: boolean): string {
  if (ratio < 0.18 && hot) {
    return isLight ? `rgba(15, 15, 18, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
  }
  if (ratio < 0.62) {
    return isLight ? `rgba(224, 60, 0, ${alpha})` : `rgba(255, 69, 0, ${alpha})`;
  }
  if (ratio < 0.82) {
    return `rgba(196, 37, 0, ${alpha * 0.9})`;
  }
  return `rgba(128, 128, 142, ${alpha * 0.72})`;
}

export function AsciiExplosionCanvas({
  rects,
  onComplete,
}: {
  rects: ShatterRect[];
  onComplete: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const completedRef = useRef(false);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      const id = window.setTimeout(() => {
        if (!completedRef.current) {
          completedRef.current = true;
          onComplete();
        }
      }, 150);
      return () => window.clearTimeout(id);
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const isLight = isLightTheme();
    const particles = spawnExplosionParticles(rects, w, h);
    const ribbons = spawnTearRibbons(rects);
    let start: number | null = null;
    let rafId = 0;

    const cx = w / 2;
    const cy = h / 2;
    const maxDiag = Math.hypot(w, h) * 0.65;

    const frame = (now: number) => {
      if (start === null) start = now;
      const elapsed = Math.max(0, now - start);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (elapsed < 260) {
        const shakeMag = (1 - elapsed / 260) * 6;
        const sx = (Math.random() - 0.5) * shakeMag * 2;
        const sy = (Math.random() - 0.5) * shakeMag * 2;
        ctx.translate(sx, sy);
      }

      if (elapsed < 300) {
        const ft = 1 - elapsed / 300;
        const flashR = Math.max(10, (0.25 + (elapsed / 300) * 0.9) * maxDiag * 0.5);
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, flashR);
        grad.addColorStop(0, isLight ? `rgba(224, 60, 0, ${ft * 0.35})` : `rgba(255, 255, 255, ${ft * 0.45})`);
        grad.addColorStop(0.28, `rgba(255, 69, 0, ${ft * 0.32})`);
        grad.addColorStop(1, 'rgba(255, 69, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(-20, -20, w + 40, h + 40);
      }

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';

      if (elapsed < 240) {
        const rt = 1 - elapsed / 240;
        ctx.font = '700 13px "JetBrains Mono Variable", ui-monospace, monospace';
        ctx.fillStyle = isLight ? `rgba(15, 15, 18, ${rt * 0.8})` : `rgba(255, 255, 255, ${rt * 0.85})`;
        for (const rib of ribbons) {
          rib.x += rib.vx;
          ctx.fillText(rib.text, rib.x, rib.y);
        }
      }

      const rings = [
        { delay: 0, dur: 660, glyphCount: 68, maxAlpha: 0.9 },
        { delay: 90, dur: 700, glyphCount: 54, maxAlpha: 0.65 },
      ];
      for (const ring of rings) {
        const re = elapsed - ring.delay;
        if (re > 0 && re < ring.dur) {
          const p = re / ring.dur;
          const eased = 1 - Math.pow(1 - p, 2.2);
          const radius = Math.max(1, eased * maxDiag);
          const alpha = (1 - p) * ring.maxAlpha;

          ctx.save();
          ctx.font = `700 ${Math.round(13 + (1 - p) * 6)}px "JetBrains Mono Variable", ui-monospace, monospace`;
          ctx.fillStyle =
            p < 0.2
              ? isLight
                ? `rgba(15, 15, 18, ${alpha})`
                : `rgba(255, 255, 255, ${alpha})`
              : `rgba(255, 69, 0, ${alpha})`;
          for (let i = 0; i < ring.glyphCount; i++) {
            const a = (i / ring.glyphCount) * Math.PI * 2 + p * 0.6;
            const gx = cx + Math.cos(a) * radius;
            const gy = cy + Math.sin(a) * radius;
            if (gx < -30 || gx > w + 30 || gy < -30 || gy > h + 30) continue;
            const ch = SHOCK_GLYPHS[(i + Math.floor(p * 12)) % SHOCK_GLYPHS.length]!;
            ctx.fillText(ch, gx, gy);
          }
          ctx.restore();
        }
      }

      let aliveCount = 0;
      for (const p of particles) {
        p.life += 1;
        if (p.life >= p.maxLife) continue;
        aliveCount += 1;

        p.px2 = p.px1;
        p.py2 = p.py1;
        p.px1 = p.x;
        p.py1 = p.y;

        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.964;
        p.vy = p.vy * 0.964 + 0.04;

        const ratio = p.life / p.maxLife;
        const alpha = Math.max(0, 1 - Math.pow(ratio, 1.4));

        const decayIdx = Math.min(
          DECAY_GLYPHS.length - 1,
          Math.floor(ratio * DECAY_GLYPHS.length),
        );
        const ch = ratio < 0.28 ? BIT_GLYPHS[p.glyphIdx]! : DECAY_GLYPHS[decayIdx]!;

        ctx.font = `${p.hero ? 700 : 500} ${p.size}px "JetBrains Mono Variable", ui-monospace, monospace`;

        if (p.hero && ratio < 0.65) {
          ctx.fillStyle = `rgba(255, 69, 0, ${alpha * 0.22})`;
          ctx.fillText(ch, p.px2, p.py2);
          ctx.fillStyle = `rgba(255, 69, 0, ${alpha * 0.45})`;
          ctx.fillText(ch, p.px1, p.py1);
        }

        ctx.fillStyle = particleColor(ratio, alpha, p.hot, isLight);
        ctx.fillText(ch, p.x, p.y);
      }

      if (!completedRef.current && (elapsed > 1700 || aliveCount === 0)) {
        completedRef.current = true;
        onComplete();
      }

      if (aliveCount > 0) {
        rafId = window.requestAnimationFrame(frame);
      } else {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
      }
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [rects, onComplete]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[60]"
    />
  );
}

export interface BurnBurst {
  id: string;
  rect: ShatterRect;
}

interface MiniShock {
  cx: number;
  cy: number;
  maxR: number;
  life: number;
  maxLife: number;
}

export function AsciiBurnBurst({ bursts }: { bursts: BurnBurst[] }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<BitParticle[]>([]);
  const shocksRef = useRef<MiniShock[]>([]);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let added = false;
    for (const b of bursts) {
      if (seenIdsRef.current.has(b.id)) continue;
      seenIdsRef.current.add(b.id);
      added = true;

      const cx = b.rect.left + b.rect.width / 2;
      const cy = b.rect.top + b.rect.height / 2;
      shocksRef.current.push({
        cx,
        cy,
        maxR: Math.max(b.rect.width, b.rect.height) * 0.85,
        life: 0,
        maxLife: 24,
      });

      for (let i = 0; i < 80; i++) {
        const px = b.rect.left + Math.random() * b.rect.width;
        const py = b.rect.top + Math.random() * b.rect.height;
        const angle = Math.atan2(py - cy, px - cx) + (Math.random() - 0.5) * 0.7;
        const speed = 2.2 + Math.random() * 7;
        const hero = Math.random() < 0.2;
        particlesRef.current.push({
          x: px,
          y: py,
          px1: px,
          py1: py,
          px2: px,
          py2: py,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.9,
          life: 0,
          maxLife: 36 + Math.random() * 24,
          glyphIdx: Math.floor(Math.random() * BIT_GLYPHS.length),
          size: hero ? 15 : 11 + Math.floor(Math.random() * 3),
          hot: Math.random() < 0.48,
          hero,
        });
      }
    }

    if (!added || rafRef.current !== null) return;

    const renderLoop = () => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafRef.current = null;
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafRef.current = null;
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
      }
      const isLight = isLightTheme();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const nextShocks: MiniShock[] = [];
      for (const s of shocksRef.current) {
        s.life += 1;
        if (s.life >= s.maxLife) continue;
        const p = s.life / s.maxLife;
        const r = Math.max(0.5, p * s.maxR);
        ctx.beginPath();
        ctx.arc(s.cx, s.cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 69, 0, ${(1 - p) * 0.7})`;
        ctx.lineWidth = Math.max(1, (1 - p) * 2.5);
        ctx.stroke();
        nextShocks.push(s);
      }
      shocksRef.current = nextShocks;

      const next: BitParticle[] = [];
      for (const p of particlesRef.current) {
        p.life += 1;
        if (p.life >= p.maxLife) continue;
        p.px1 = p.x;
        p.py1 = p.y;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.94;
        p.vy *= 0.94;

        const ratio = p.life / p.maxLife;
        const alpha = 1 - ratio;
        ctx.font = `${p.hero ? 700 : 500} ${p.size}px "JetBrains Mono Variable", ui-monospace, monospace`;
        ctx.fillStyle = particleColor(ratio, alpha, p.hot, isLight);
        const ch =
          DECAY_GLYPHS[Math.min(DECAY_GLYPHS.length - 1, Math.floor(ratio * DECAY_GLYPHS.length))]!;
        ctx.fillText(ch, p.x, p.y);
        next.push(p);
      }

      particlesRef.current = next;
      if (next.length > 0 || nextShocks.length > 0) {
        rafRef.current = window.requestAnimationFrame(renderLoop);
      } else {
        ctx.clearRect(0, 0, w, h);
        rafRef.current = null;
      }
    };

    rafRef.current = window.requestAnimationFrame(renderLoop);
  }, [bursts]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[55]"
    />
  );
}
