import { useEffect, useRef } from 'react';

const FIELD_GLYPHS = ['·', '·', ':', '-', '+', '░', '▒'];
const PEER_SLOTS = [
  { angle: 0.72, radius: 102 },
  { angle: 2.45, radius: 126 },
  { angle: 4.05, radius: 86 },
  { angle: 5.35, radius: 116 },
  { angle: 1.58, radius: 134 },
  { angle: 3.38, radius: 96 },
];

const MARK_SQUARES: Array<[number, number]> = [
  [0, 0],
  [1, 1],
  [2, 0],
  [2, 2],
  [0, 2],
];

function isLightTheme(): boolean {
  if (typeof document === 'undefined') return false;
  const attr = document.documentElement.dataset.theme;
  if (attr === 'light') return true;
  if (attr === 'dark') return false;
  return window.matchMedia('(prefers-color-scheme: light)').matches;
}

export function AsciiStageCanvas({
  dimmed,
  armed,
  hovered,
  peerCount,
}: {
  dimmed: boolean;
  armed: boolean;
  hovered: boolean;
  peerCount: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ dimmed, armed, hovered, peerCount });
  stateRef.current = { dimmed, armed, hovered, peerCount };
  const mouseRef = useRef<{ x: number; y: number; active: boolean }>({
    x: -9999,
    y: -9999,
    active: false,
  });

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      mouseRef.current = { x: e.clientX, y: e.clientY, active: true };
    };
    const onLeave = () => {
      mouseRef.current.active = false;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = window.innerWidth;
    let h = window.innerHeight;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let angle = -Math.PI / 3;
    let hoverMix = 0;
    let t = 0;
    let rafId = 0;

    const draw = () => {
      const {
        dimmed: isDimmed,
        armed: isArmed,
        hovered: isHovered,
        peerCount: peers,
      } = stateRef.current;
      hoverMix += ((isHovered ? 1 : 0) - hoverMix) * 0.12;

      const isLight = isLightTheme();
      ctx.clearRect(0, 0, w, h);

      const monoRgb = isLight ? '13, 13, 16' : '244, 244, 246';
      const orangeRgb = isLight ? '224, 60, 0' : '255, 69, 0';

      // Locate integrated radar center from #radar-anchor when visible
      let cx = w / 2;
      let cy = Math.min(h * 0.36, 290);
      let radarR = w < 640 ? 120 : 146;
      if (!isDimmed) {
        const anchor = document.getElementById('radar-anchor');
        if (anchor) {
          const rect = anchor.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            cx = rect.left + rect.width / 2;
            cy = rect.top + rect.height / 2;
            radarR = Math.min(rect.width, rect.height) * 0.46;
          }
        }
      }

      // 1. Reactive ASCII field across viewport
      const cell = 24;
      const cols = Math.ceil(w / cell) + 1;
      const rows = Math.ceil(h / cell) + 1;
      const mx = mouseRef.current.x;
      const my = mouseRef.current.y;
      const mouseActive = mouseRef.current.active;

      ctx.font = '500 10.5px "JetBrains Mono Variable", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let row = 0; row < rows; row++) {
        const py = row * cell + cell * 0.5;
        for (let col = 0; col < cols; col++) {
          const px = col * cell + cell * 0.5;
          const wave =
            0.5 +
            0.5 *
              Math.sin(col * 0.24 + t * 0.9) *
              Math.cos(row * 0.24 - t * 0.65);

          let sweepEnergy = 0;
          if (!isDimmed) {
            const dx = px - cx;
            const dy = py - cy;
            const dist = Math.hypot(dx, dy);
            if (dist > 26 && dist < radarR + 75) {
              const cellAngle = Math.atan2(dy, dx);
              const delta = (angle - cellAngle + Math.PI * 2) % (Math.PI * 2);
              if (delta < 0.9) {
                const radialFade = Math.max(0, 1 - Math.max(0, dist - radarR) / 75);
                sweepEnergy = Math.pow(1 - delta / 0.9, 1.8) * radialFade;
              }
            }
          }

          let cursorEnergy = 0;
          if (mouseActive) {
            const md = Math.hypot(px - mx, py - my);
            if (md < 140) {
              cursorEnergy = Math.pow(1 - md / 140, 1.8);
            }
          }

          const baseAlpha = isDimmed
            ? (isLight ? 0.03 : 0.02) + wave * (isLight ? 0.04 : 0.03)
            : (isLight ? 0.045 : 0.032) + wave * (isLight ? 0.075 : 0.068);

          const glow = Math.max(sweepEnergy * 0.42, cursorEnergy * 0.34);
          const alpha = Math.min(0.75, baseAlpha + glow);

          if (alpha < 0.025) continue;

          const glyphIdx = Math.min(
            FIELD_GLYPHS.length - 1,
            Math.floor((wave * 0.6 + glow * 1.4) * FIELD_GLYPHS.length),
          );
          const glyph = FIELD_GLYPHS[glyphIdx]!;

          if (glow > 0.08 || isArmed) {
            const mix = Math.min(1, glow * 2.4 + (isArmed ? 0.3 : 0));
            ctx.fillStyle =
              mix > 0.25
                ? `rgba(${orangeRgb}, ${alpha})`
                : `rgba(${monoRgb}, ${alpha})`;
          } else {
            ctx.fillStyle = `rgba(${monoRgb}, ${alpha})`;
          }

          ctx.fillText(glyph, px, py);
        }
      }

      // 2. Integrated center radar (empty state)
      if (!isDimmed) {
        // Subtle ambient orange core aura
        const aura = ctx.createRadialGradient(cx, cy, 0, cx, cy, radarR * 1.15);
        aura.addColorStop(0, `rgba(${orangeRgb}, ${0.08 + hoverMix * 0.06})`);
        aura.addColorStop(0.55, `rgba(${orangeRgb}, 0.02)`);
        aura.addColorStop(1, `rgba(${orangeRgb}, 0)`);
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(cx, cy, radarR * 1.15, 0, Math.PI * 2);
        ctx.fill();

        // Crosshair axes
        const axisH = ctx.createLinearGradient(cx - radarR, cy, cx + radarR, cy);
        axisH.addColorStop(0, `rgba(${monoRgb}, 0)`);
        axisH.addColorStop(0.5, `rgba(${monoRgb}, 0.14)`);
        axisH.addColorStop(1, `rgba(${monoRgb}, 0)`);
        ctx.strokeStyle = axisH;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - radarR, cy);
        ctx.lineTo(cx + radarR, cy);
        ctx.stroke();

        const axisV = ctx.createLinearGradient(cx, cy - radarR, cx, cy + radarR);
        axisV.addColorStop(0, `rgba(${monoRgb}, 0)`);
        axisV.addColorStop(0.5, `rgba(${monoRgb}, 0.14)`);
        axisV.addColorStop(1, `rgba(${monoRgb}, 0)`);
        ctx.strokeStyle = axisV;
        ctx.beginPath();
        ctx.moveTo(cx, cy - radarR);
        ctx.lineTo(cx, cy + radarR);
        ctx.stroke();

        // Signal Orange sweeping phosphor wedge
        const trailSpan = 0.92;
        const slices = 20;
        for (let s = 0; s < slices; s++) {
          const t0 = s / slices;
          const t1 = (s + 1) / slices;
          const a0 = angle - trailSpan * (1 - t0);
          const a1 = angle - trailSpan * (1 - t1);
          const wedgeAlpha = Math.pow(t1, 2.2) * (0.14 + hoverMix * 0.08);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, radarR, a0, a1);
          ctx.closePath();
          ctx.fillStyle = `rgba(${orangeRgb}, ${wedgeAlpha})`;
          ctx.fill();
        }

        // Concentric rings + ASCII perimeter ticks
        const ringDefs = [
          { scale: 0.32, steps: 18, glyph: '·' },
          { scale: 0.56, steps: 28, glyph: '·' },
          { scale: 0.78, steps: 40, glyph: '+' },
          { scale: 1.0, steps: 56, glyph: '·' },
        ];

        ctx.font = '500 9.5px "JetBrains Mono Variable", ui-monospace, monospace';
        for (const ring of ringDefs) {
          const rr = radarR * ring.scale;
          ctx.beginPath();
          ctx.arc(cx, cy, rr, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${monoRgb}, ${0.09 + hoverMix * 0.06})`;
          ctx.lineWidth = 1;
          ctx.stroke();

          for (let i = 0; i < ring.steps; i++) {
            const a = (i / ring.steps) * Math.PI * 2;
            const delta = (angle - a + Math.PI * 2) % (Math.PI * 2);
            const ping = delta < 0.75 ? Math.pow(1 - delta / 0.75, 1.8) : 0;
            const alpha = 0.16 + ping * (0.55 + hoverMix * 0.25);

            ctx.fillStyle =
              ping > 0.35
                ? `rgba(${orangeRgb}, ${alpha})`
                : `rgba(${monoRgb}, ${alpha})`;
            const ch = ping > 0.72 ? '∘' : ring.glyph;
            ctx.fillText(ch, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
          }
        }

        // Peer signal echoes
        const shownPeers = Math.min(peers, PEER_SLOTS.length);
        for (let i = 0; i < shownPeers; i++) {
          const slot = PEER_SLOTS[i]!;
          const sr = Math.min(radarR * 0.92, slot.radius);
          const delta = (angle - slot.angle + Math.PI * 2) % (Math.PI * 2);
          const pulse = delta < 2.2 ? Math.pow(1 - delta / 2.2, 2.0) : 0.12;
          const bx = cx + Math.cos(slot.angle) * sr;
          const by = cy + Math.sin(slot.angle) * sr;

          if (pulse > 0.25) {
            ctx.beginPath();
            ctx.arc(bx, by, 4 + (1 - pulse) * 10, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(${orangeRgb}, ${pulse * 0.5})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(bx, by, 2.6, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${orangeRgb}, ${0.35 + pulse * 0.65})`;
          ctx.fill();
        }

        // Bright Signal Orange leading vector
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(angle) * radarR, cy + Math.sin(angle) * radarR);
        ctx.strokeStyle = `rgba(${orangeRgb}, ${0.74 + hoverMix * 0.26})`;
        ctx.lineWidth = 1.3;
        ctx.stroke();

        // Center 5-square uniform monochrome mark (no orange center dot/square)
        const unit = 5.5 + hoverMix * 1.1;
        const total = unit * 3;
        const ox = cx - total / 2;
        const oy = cy - total / 2;
        ctx.fillStyle = isArmed
          ? `rgba(${orangeRgb}, 0.95)`
          : `rgba(${monoRgb}, ${0.88 + hoverMix * 0.12})`;
        for (const [sx, sy] of MARK_SQUARES) {
          ctx.fillRect(ox + sx * unit, oy + sy * unit, unit, unit);
        }
      }

      if (!reduced) {
        angle = (angle + 0.015 + hoverMix * 0.018) % (Math.PI * 2);
        t += 0.018;
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
}
