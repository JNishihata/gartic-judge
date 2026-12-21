import { useEffect, useState } from "react";

const LOOPS = 3;

interface Props {
  value: number;
  decimals?: number;
  start: boolean;
  duration?: number;
}

export function RollingNumber({ value, decimals = 0, start, duration = 1500 }: Props) {
  const chars = value.toFixed(decimals).split("");
  let digitIndex = 0;

  return (
    <span className="roll" aria-label={value.toFixed(decimals)}>
      {chars.map((ch, i) => {
        if (!/\d/.test(ch)) return <span key={i} className="roll-sep">{ch}</span>;
        const order = digitIndex++;
        return <Reel key={i} digit={Number(ch)} start={start} ms={duration + order * 180} />;
      })}
    </span>
  );
}

function Reel({ digit, start, ms }: { digit: number; start: boolean; ms: number }) {
  const [rolled, setRolled] = useState(false);

  useEffect(() => {
    if (!start) {
      setRolled(false);
      return;
    }
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setRolled(true)));
    return () => cancelAnimationFrame(id);
  }, [start]);

  const target = LOOPS * 10 + digit;
  const cells = Array.from({ length: target + 1 }, (_, i) => i % 10);

  return (
    <span className="reel" aria-hidden>
      <span
        className="reel-strip"
        style={{
          transform: `translateY(${rolled ? -target : 0}em)`,
          transitionDuration: rolled ? `${ms}ms` : "0ms",
        }}
      >
        {cells.map((n, i) => (
          <span key={i}>{n}</span>
        ))}
      </span>
    </span>
  );
}
