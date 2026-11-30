/*
 * The draw, as a one-armed bandit's reel: the other names spin past while the answer is being asked
 * for, and once it is known the reel slows down and lands on it.
 *
 * Everything moves by `transform` inside a box of fixed height, so nothing around it shifts. With
 * reduced motion asked for, the reel does not spin and lands at once.
 */

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

/** Row height in px; the window shows three rows, the middle one is the pick. */
export const ROW = 64;
const LAND_MS = 3200;

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function shuffled<T>(items: T[]): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

interface Props {
  /** Every name the giver could draw (everybody but themselves). */
  names: string[];
  /** The answer, once it is known. */
  target: string | null;
  onLanded: () => void;
}

export default function SlotReel({ names, target, onLanded }: Props) {
  const pool = names.length > 0 ? names : ['?'];
  // While spinning: the pool, three times over, looping by exactly one pool's height.
  const spinStrip = useMemo(() => [...pool, ...pool, ...pool], [pool.join('\u0000')]);
  // When landing: ~28 rows of shuffled names, then the target in the middle row and one after it.
  const landStrip = useMemo(() => {
    if (target === null) return [];
    const rows: string[] = [];
    while (rows.length < 28) rows.push(...shuffled(pool));
    const before = rows[27];
    // The row under the pick: anybody but the one just above it, so the window does not read as
    // the same name twice around the answer.
    const after = shuffled(pool).find((n) => n !== before && n !== target) ?? pool[0];
    return [...rows.slice(0, 28), target, after];
  }, [target]);

  const [offset, setOffset] = useState(0);
  const [moving, setMoving] = useState(false);
  const landed = useRef(false);

  useEffect(() => {
    if (target === null) return;
    if (reducedMotion()) {
      onLanded();
      return;
    }
    // Start one row in, then on the next frames slide so the target sits in the middle row.
    setMoving(false);
    setOffset(0);
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setMoving(true);
        setOffset(-(landStrip.length - 3) * ROW);
      });
    });
    // Belt and braces: a tab in the background may never fire transitionend.
    const fallback = window.setTimeout(() => finish(), LAND_MS + 600);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      window.clearTimeout(fallback);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const finish = () => {
    if (landed.current) return;
    landed.current = true;
    // A beat on the landed name before the reveal.
    window.setTimeout(onLanded, 450);
  };

  const spinning = target === null;
  const strip = spinning ? spinStrip : landStrip;

  return (
    <div className="gd-slot" style={{ height: ROW * 3 }} aria-hidden="true">
      <div
        className={spinning ? 'gd-slot-strip gd-slot-strip--spin' : 'gd-slot-strip'}
        style={
          spinning
            ? ({
                '--gd-loop': `${-pool.length * ROW}px`,
                '--gd-loop-ms': `${Math.max(240, pool.length * 70)}ms`,
              } as CSSProperties)
            : {
                transform: `translateY(${offset}px)`,
                transition: moving ? `transform ${LAND_MS}ms cubic-bezier(0.1, 0.75, 0.15, 1)` : 'none',
              }
        }
        onTransitionEnd={spinning ? undefined : finish}
      >
        {strip.map((name, i) => (
          <div
            key={i}
            className={!spinning && i === landStrip.length - 2 ? 'gd-slot-row gd-slot-row--target' : 'gd-slot-row'}
            style={{ height: ROW }}
          >
            {name}
          </div>
        ))}
      </div>
      <div className="gd-slot-window" style={{ top: ROW, height: ROW }} />
    </div>
  );
}

/** Paper confetti falling through the stage once. Positioned absolutely; it takes up no room. */
export function Confetti({ count = 48 }: { count?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.6,
        duration: 1.8 + Math.random() * 1.6,
        drift: (Math.random() - 0.5) * 160,
        spin: (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 720),
        color: ['#ff0000', '#ffff00', '#00a000', '#0000ff', '#ff00ff', '#00c0c0', '#ff8000'][i % 7],
        wide: Math.random() < 0.5,
      })),
    [count]
  );
  if (reducedMotion()) return null;
  return (
    <div className="gd-confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="gd-confetti-piece"
          style={
            {
              left: `${p.left}%`,
              background: p.color,
              width: p.wide ? 10 : 6,
              height: p.wide ? 6 : 12,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.duration}s`,
              '--gd-drift': `${p.drift}px`,
              '--gd-spin': `${p.spin}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
