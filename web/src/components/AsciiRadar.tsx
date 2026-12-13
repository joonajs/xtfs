import { useEffect, useRef } from 'react';

export function AsciiRadar({
  armed,
  hovered,
}: {
  armed: boolean;
  hovered: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ armed, hovered });
  stateRef.current = { armed, hovered };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 220;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let angle = -Math.PI / 3;
    let rafId = 0;

    const draw = () => {
      const { armed: isArmed, hovered: isHovered } = stateRef.current;
      const isLight =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-color-scheme: light)').matches;

      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;

      const baseRgb = isArmed
        ? '255, 59, 31'
        : isLight
          ? '10, 10, 14'
          : '237, 237, 240';

      // Crosshair axes
      ctx.strokeStyle = `rgba(${baseRgb}, 0.1)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, 18);
      ctx.lineTo(cx, size - 18);
      ctx.moveTo(18, cy);
      ctx.lineTo(size - 18, cy);
      ctx.stroke();

      // Dotted ASCII rings
      const rings = [
        { r: 34, steps: 16, glyph: '·' },
        { r: 62, steps: 28, glyph: ':' },
        { r: 90, steps: 40, glyph: '+' },
      ];

      ctx.font = '500 10px "JetBrains Mono Variable", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (const ring of rings) {
        for (let i = 0; i < ring.steps; i++) {
          const a = (i / ring.steps) * Math.PI * 2;
          let diff = Math.abs(((a - angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
          diff = Math.min(diff, Math.PI * 2 - diff);
          const ping = Math.max(0, 1 - diff / 0.55);
          const alpha = 0.16 + ping * (isHovered ? 0.72 : 0.48);

          ctx.fillStyle = `rgba(${baseRgb}, ${alpha})`;
          ctx.fillText(
            ping > 0.65 ? (isArmed ? '×' : '░') : ring.glyph,
            cx + Math.cos(a) * ring.r,
            cy + Math.sin(a) * ring.r,
          );
        }
      }

      // Sweeping telemetry vector
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(angle) * 90, cy + Math.sin(angle) * 90);
      ctx.strokeStyle = isArmed
        ? 'rgba(255, 59, 31, 0.75)'
        : `rgba(${baseRgb}, ${isHovered ? 0.65 : 0.36})`;
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.restore();

      // Center core glyph
      ctx.fillStyle = isArmed
        ? 'rgba(255, 59, 31, 0.95)'
        : isHovered
          ? `rgba(${baseRgb}, 0.95)`
          : 'rgba(34, 242, 168, 0.85)';
      ctx.font = '700 13px "JetBrains Mono Variable", ui-monospace, monospace';
      ctx.fillText(isArmed ? '×' : '◇', cx, cy);

      if (!reduced) {
        angle = (angle + (isHovered ? 0.036 : 0.016)) % (Math.PI * 2);
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="select-none"
    />
  );
}
