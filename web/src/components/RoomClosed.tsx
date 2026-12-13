import { useEffect, useRef, useState } from 'react';
import { Flame } from 'lucide-react';
import { motion } from 'motion/react';
import { AsciiExplosionCanvas, type ShatterRect } from './AsciiExplosionCanvas';
import { CornerBrackets } from './CornerBrackets';
import { ScrambleText } from './ScrambleText';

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
    const motes = Array.from({ length: 42 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vy: -(0.18 + Math.random() * 0.42),
      vx: (Math.random() - 0.5) * 0.18,
      alpha: 0.08 + Math.random() * 0.18,
      ch: glyphs[Math.floor(Math.random() * glyphs.length)]!,
      orange: Math.random() < 0.25,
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
          ? `rgba(255, 59, 31, ${m.alpha})`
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
  const [settled, setSettled] = useState(false);

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center p-4">
      <AmbientAshCanvas />
      <AsciiExplosionCanvas
        rects={shatterRects}
        onComplete={() => setSettled(true)}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ delay: 0.48, duration: 0.35, ease: 'easeOut' }}
        className="relative z-10 w-full max-w-md rounded-xl card-surface p-7 text-center"
      >
        <CornerBrackets tone="burn" size={8} hoverBright={false} />

        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-[#ff3b1f]/45 bg-[#ff3b1f]/12 text-[#ff3b1f]">
          <Flame className="h-5 w-5" />
        </div>

        <p className="mt-5 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#ff5a42]">
          <ScrambleText text="// SIGNAL TERMINATED" duration={480} />
        </p>

        <h1 className="mt-2 font-mono text-base font-semibold tracking-tight text-[var(--text)] sm:text-lg">
          ROOM DESTROYED · BYTES ZEROED
        </h1>

        <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
          Temporary directory unlinked and all live sessions terminated. Start a new room on the host when needed.
        </p>

        <div className="mt-5 flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2 font-mono text-[11px] text-[var(--text-muted)]">
          <span>STATUS: {settled ? 'WIPED' : 'PURGING'}</span>
          <span className="tabular-nums text-[var(--text-subtle)]">
            0x00000000 <span className="animate-pulse text-[#ff3b1f]">_</span>
          </span>
        </div>
      </motion.div>
    </div>
  );
}
