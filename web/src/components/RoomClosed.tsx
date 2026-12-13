import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { AsciiExplosionCanvas, type ShatterRect } from './AsciiExplosionCanvas';
import { XtempsMark } from './XtempsLogo';

function AmbientAshCanvas() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const canvas = ref.current;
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

    const glyphs = ['0', '1', '·', '░'];
    const motes = Array.from({ length: 44 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vy: -(0.18 + Math.random() * 0.42),
      vx: (Math.random() - 0.5) * 0.16,
      alpha: 0.08 + Math.random() * 0.18,
      ch: glyphs[Math.floor(Math.random() * glyphs.length)]!,
      orange: Math.random() < 0.32,
    }));

    let rafId = 0;
    const tick = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.font = '500 11px "JetBrains Mono Variable", ui-monospace, monospace';
      for (const m of motes) {
        m.x += m.vx;
        m.y += m.vy;
        if (m.y < -12) {
          m.y = h + 12;
          m.x = Math.random() * w;
        }
        ctx.fillStyle = m.orange
          ? `rgba(255, 69, 0, ${m.alpha})`
          : `rgba(148, 148, 160, ${m.alpha})`;
        ctx.fillText(m.ch, m.x, m.y);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
}

export function RoomClosed({ shatterRects }: { shatterRects: ShatterRect[] }) {
  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center p-4">
      <AmbientAshCanvas />
      <AsciiExplosionCanvas rects={shatterRects} onComplete={() => {}} />

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.78, duration: 0.42, ease: 'easeOut' }}
        className="relative z-10 max-w-sm text-center"
      >
        <XtempsMark accentCenter className="mx-auto h-9 w-9 text-[var(--text)]" />
        <h1 className="mt-5 text-lg font-medium tracking-[-0.02em] text-[var(--text)]">
          Room destroyed
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
          All files and messages have been permanently deleted.
        </p>
      </motion.div>
    </div>
  );
}
