import { useEffect, useState } from 'react';

const GLYPHS = '01░▒▓/_#×+';

export function ScrambleText({
  text,
  duration = 340,
  className = '',
}: {
  text: string;
  duration?: number;
  className?: string;
}) {
  const [display, setDisplay] = useState(text);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setDisplay(text);
      return;
    }

    let start: number | null = null;
    let rafId = 0;

    const tick = (now: number) => {
      if (start === null) start = now;
      const progress = Math.min(1, Math.max(0, (now - start) / duration));
      const lockedCount = Math.floor(progress * text.length);

      let out = '';
      for (let i = 0; i < text.length; i++) {
        const ch = text[i]!;
        if (ch === ' ' || ch === '\n' || i < lockedCount) {
          out += ch;
        } else {
          out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)]!;
        }
      }
      setDisplay(out);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setDisplay(text);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [text, duration]);

  return <span className={className}>{display}</span>;
}
