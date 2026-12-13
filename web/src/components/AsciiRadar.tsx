import { useEffect, useRef } from 'react';

const PEER_SLOTS = [
  { angle: 0.72, radius: 96 },
  { angle: 2.45, radius: 118 },
  { angle: 4.05, radius: 82 },
  { angle: 5.35, radius: 110 },
  { angle: 1.58, radius: 124 },
  { angle: 3.38, radius: 92 },
];

export function AsciiRadar({
  armed,
  hovered,
  peerCount,
}: {
  armed: boolean;
  hovered: boolean;
  peerCount: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ armed, hovered, peerCount });
  stateRef.current = { armed, hovered, peerCount };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 320;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let angle = -Math.PI / 3;
    let hoverMix = 0;
    let rafId = 0;

    const draw = () => {
      const { armed: isArmed, hovered: isHovered, peerCount: peers } = stateRef.current;
      hoverMix += ((isHovered ? 1 : 0) - hoverMix) * 0.12;

      const isLight =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-color-scheme: light)').matches;

      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const maxR = 148;

      const baseRgb = isArmed
        ? '255, 59, 31'
        : isLight
          ? '12, 12, 15'
          : '244, 244, 246';

      // Subtle radial-fading local dot matrix inside the radar (blends cleanly to 0 at edge)
      const step = 16;
      for (let gx = -9; gx <= 9; gx++) {
        for (let gy = -9; gy <= 9; gy++) {
          const px = cx + gx * step;
          const py = cy + gy * step;
          const dist = Math.hypot(px - cx, py - cy);
          if (dist > maxR || dist < 24) continue;
          const fade = Math.pow(1 - dist / maxR, 1.35);
          ctx.fillStyle = `rgba(${baseRgb}, ${0.065 * fade})`;
          ctx.fillRect(px - 0.5, py - 0.5, 1.25, 1.25);
        }
      }

      // Ultra-fine hairline crosshairs fading toward perimeter
      const axisGradH = ctx.createLinearGradient(cx - maxR, cy, cx + maxR, cy);
      axisGradH.addColorStop(0, `rgba(${baseRgb}, 0)`);
      axisGradH.addColorStop(0.5, `rgba(${baseRgb}, 0.09)`);
      axisGradH.addColorStop(1, `rgba(${baseRgb}, 0)`);
      ctx.strokeStyle = axisGradH;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - maxR, cy);
      ctx.lineTo(cx + maxR, cy);
      ctx.stroke();

      const axisGradV = ctx.createLinearGradient(cx, cy - maxR, cx, cy + maxR);
      axisGradV.addColorStop(0, `rgba(${baseRgb}, 0)`);
      axisGradV.addColorStop(0.5, `rgba(${baseRgb}, 0.09)`);
      axisGradV.addColorStop(1, `rgba(${baseRgb}, 0)`);
      ctx.strokeStyle = axisGradV;
      ctx.beginPath();
      ctx.moveTo(cx, cy - maxR);
      ctx.lineTo(cx, cy + maxR);
      ctx.stroke();

      // Smooth phosphor sweep wedge (trailing cone)
      const trailSpan = 0.85;
      const slices = 18;
      for (let s = 0; s < slices; s++) {
        const t0 = s / slices;
        const t1 = (s + 1) / slices;
        const a0 = angle - trailSpan * (1 - t0);
        const a1 = angle - trailSpan * (1 - t1);
        const wedgeAlpha = Math.pow(t1, 2.2) * (0.08 + hoverMix * 0.05);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, 134, a0, a1);
        ctx.closePath();
        ctx.fillStyle = `rgba(${baseRgb}, ${wedgeAlpha})`;
        ctx.fill();
      }

      // Delicate concentric rings + ASCII ticks
      const rings = [
        { r: 44, steps: 20, glyph: '·', ringAlpha: 0.06 },
        { r: 74, steps: 32, glyph: '·', ringAlpha: 0.055 },
        { r: 104, steps: 44, glyph: '+', ringAlpha: 0.05 },
        { r: 134, steps: 56, glyph: '·', ringAlpha: 0.04 },
      ];

      ctx.font = '500 9.5px "JetBrains Mono Variable", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (const ring of rings) {
        ctx.beginPath();
        ctx.arc(cx, cy, ring.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${baseRgb}, ${ring.ringAlpha + hoverMix * 0.04})`;
        ctx.lineWidth = 1;
        ctx.stroke();

        for (let i = 0; i < ring.steps; i++) {
          const a = (i / ring.steps) * Math.PI * 2;
          // Trailing distance behind sweep angle
          const delta = (angle - a + Math.PI * 2) % (Math.PI * 2);
          const ping = delta < 0.7 ? Math.pow(1 - delta / 0.7, 1.8) : 0;
          const alpha = 0.14 + ping * (0.48 + hoverMix * 0.25);

          ctx.fillStyle = `rgba(${baseRgb}, ${alpha})`;
          const ch = ping > 0.72 ? (isArmed ? '×' : '∘') : ring.glyph;
          ctx.fillText(ch, cx + Math.cos(a) * ring.r, cy + Math.sin(a) * ring.r);
        }
      }

      // Transient peer echoes
      const shownPeers = Math.min(peers, PEER_SLOTS.length);
      for (let i = 0; i < shownPeers; i++) {
        const slot = PEER_SLOTS[i]!;
        const delta = (angle - slot.angle + Math.PI * 2) % (Math.PI * 2);
        const pulse = delta < 2.2 ? Math.pow(1 - delta / 2.2, 2.0) : 0.08;
        const bx = cx + Math.cos(slot.angle) * slot.radius;
        const by = cy + Math.sin(slot.angle) * slot.radius;

        if (pulse > 0.25) {
          ctx.beginPath();
          ctx.arc(bx, by, 4 + (1 - pulse) * 8, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${baseRgb}, ${pulse * 0.35})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${baseRgb}, ${0.22 + pulse * 0.7})`;
        ctx.fill();
      }

      // Leading sweep vector
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(angle) * 134, cy + Math.sin(angle) * 134);
      ctx.strokeStyle = `rgba(${baseRgb}, ${0.34 + hoverMix * 0.3})`;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Center 5-square XTEMPS X mark
      const unit = 5 + hoverMix * 0.8;
      const total = unit * 3;
      const ox = cx - total / 2;
      const oy = cy - total / 2;
      ctx.fillStyle = isArmed
        ? 'rgba(255, 59, 31, 0.95)'
        : `rgba(${baseRgb}, ${0.78 + hoverMix * 0.22})`;
      const squares: Array<[number, number]> = [
        [0, 0],
        [1, 1],
        [2, 0],
        [2, 2],
        [0, 2],
      ];
      for (const [sx, sy] of squares) {
        ctx.fillRect(ox + sx * unit, oy + sy * unit, unit, unit);
      }

      if (!reduced) {
        angle = (angle + 0.014 + hoverMix * 0.016) % (Math.PI * 2);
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
      className="h-[260px] w-[260px] select-none sm:h-[320px] sm:w-[320px]"
    />
  );
}
