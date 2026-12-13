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
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  glyphIdx: number;
  size: number;
  hot: boolean;
}

const DECAY_GLYPHS = ['█', '▓', '▒', '░', '0', '1', '×', '+', '▪', '·'];
const BIT_GLYPHS = ['0', '1', '▓', '▒', '░', '×', '+', '▪', '/', '\\', '#', 'Δ', '◊'];

function spawnExplosionParticles(rects: ShatterRect[], w: number, h: number): BitParticle[] {
  const cx = w / 2;
  const cy = h / 2;
  const particles: BitParticle[] = [];
  const totalTarget = 460;

  if (rects.length > 0) {
    const perRect = Math.max(18, Math.floor(totalTarget / rects.length));
    for (const r of rects) {
      if (r.width <= 0 || r.height <= 0) continue;
      for (let i = 0; i < perRect && particles.length < 520; i++) {
        const px = r.left + Math.random() * r.width;
        const py = r.top + Math.random() * r.height;
        const dx = px - cx;
        const dy = py - cy;
        const dist = Math.max(24, Math.hypot(dx, dy));
        const blast = 4.2 + Math.random() * 11.5;
        const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.65;

        particles.push({
          x: px,
          y: py,
          vx: Math.cos(angle) * blast + (dx / dist) * 2.5,
          vy: Math.sin(angle) * blast - 1.2 + (Math.random() - 0.5) * 3,
          life: 0,
          maxLife: 70 + Math.random() * 55,
          glyphIdx: Math.floor(Math.random() * BIT_GLYPHS.length),
          size: 11 + Math.floor(Math.random() * 5),
          hot: Math.random() < 0.42,
        });
      }
    }
  }

  // Fill remainder with crisp core burst
  while (particles.length < 380) {
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.random() * 48;
    const speed = 3 + Math.random() * 14;
    particles.push({
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0,
      maxLife: 65 + Math.random() * 55,
      glyphIdx: Math.floor(Math.random() * BIT_GLYPHS.length),
      size: 11 + Math.floor(Math.random() * 6),
      hot: Math.random() < 0.5,
    });
  }

  return particles;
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
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const particles = spawnExplosionParticles(rects, w, h);
    let start: number | null = null;
    let rafId = 0;

    const cx = w / 2;
    const cy = h / 2;

    const frame = (now: number) => {
      if (start === null) start = now;
      const elapsed = Math.max(0, now - start);
      ctx.clearRect(0, 0, w, h);

      // 0-420ms: Shockwave ring + faint scanline flash
      if (elapsed < 420) {
        const t = Math.min(1, elapsed / 420);
        const radius = Math.max(0.5, t * Math.hypot(w, h) * 0.55);
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 59, 31, ${(1 - t) * 0.65})`;
        ctx.lineWidth = Math.max(1, (1 - t) * 3);
        ctx.stroke();
        ctx.restore();
      }

      if (elapsed < 130) {
        ctx.save();
        ctx.fillStyle = `rgba(255, 255, 255, ${(1 - elapsed / 130) * 0.14})`;
        for (const r of rects) {
          ctx.fillRect(r.left, r.top + r.height * 0.45, r.width, 2);
        }
        ctx.restore();
      }

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';

      let aliveCount = 0;
      for (const p of particles) {
        p.life += 1;
        if (p.life >= p.maxLife) continue;
        aliveCount += 1;

        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.962;
        p.vy = p.vy * 0.962 + 0.045;

        const ratio = p.life / p.maxLife;
        const alpha = Math.max(0, 1 - Math.pow(ratio, 1.45));

        let color: string;
        if (ratio < 0.18 && p.hot) {
          color = `rgba(255, 255, 255, ${alpha})`;
        } else if (ratio < 0.68) {
          color = `rgba(255, 59, 31, ${alpha})`;
        } else {
          color = `rgba(148, 148, 160, ${alpha * 0.75})`;
        }

        const decayIdx = Math.min(
          DECAY_GLYPHS.length - 1,
          Math.floor(ratio * DECAY_GLYPHS.length),
        );
        const ch =
          ratio < 0.25 ? BIT_GLYPHS[p.glyphIdx]! : DECAY_GLYPHS[decayIdx]!;

        ctx.font = `600 ${p.size}px "JetBrains Mono Variable", ui-monospace, monospace`;
        ctx.fillStyle = color;
        ctx.fillText(ch, p.x, p.y);
      }

      if (!completedRef.current && (elapsed > 1450 || aliveCount === 0)) {
        completedRef.current = true;
        onComplete();
      }

      if (aliveCount > 0) {
        rafId = window.requestAnimationFrame(frame);
      } else {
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

export function AsciiBurnBurst({ bursts }: { bursts: BurnBurst[] }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<BitParticle[]>([]);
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
      for (let i = 0; i < 48; i++) {
        const px = b.rect.left + Math.random() * b.rect.width;
        const py = b.rect.top + Math.random() * b.rect.height;
        const angle = Math.atan2(py - cy, px - cx) + (Math.random() - 0.5) * 0.6;
        const speed = 1.8 + Math.random() * 5.2;
        particlesRef.current.push({
          x: px,
          y: py,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.8,
          life: 0,
          maxLife: 34 + Math.random() * 20,
          glyphIdx: Math.floor(Math.random() * BIT_GLYPHS.length),
          size: 11 + Math.floor(Math.random() * 3),
          hot: Math.random() < 0.4,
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
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const next: BitParticle[] = [];
      for (const p of particlesRef.current) {
        p.life += 1;
        if (p.life >= p.maxLife) continue;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.94;
        p.vy *= 0.94;

        const ratio = p.life / p.maxLife;
        const alpha = 1 - ratio;
        ctx.font = `600 ${p.size}px "JetBrains Mono Variable", ui-monospace, monospace`;
        ctx.fillStyle =
          ratio < 0.2 && p.hot
            ? `rgba(255,255,255,${alpha})`
            : `rgba(255,59,31,${alpha})`;
        const ch = DECAY_GLYPHS[Math.min(DECAY_GLYPHS.length - 1, Math.floor(ratio * DECAY_GLYPHS.length))]!;
        ctx.fillText(ch, p.x, p.y);
        next.push(p);
      }

      particlesRef.current = next;
      if (next.length > 0) {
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
