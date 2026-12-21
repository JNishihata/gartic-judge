import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

type Phase = "dark" | "intro" | "move" | "shown";

const ORDER: Phase[] = ["dark", "intro", "move", "shown"];
const NORMAL_STEPS: [Phase, number][] = [["intro", 500], ["move", 1900], ["shown", 2650]];
const ANIMATION_MS: Record<Phase, number> = { dark: 0, intro: 900, move: 750, shown: 0 };

function fastSteps(from: Phase): [Phase, number][] {
  const steps: [Phase, number][] = [];
  let at = 0;
  for (const phase of ORDER.slice(ORDER.indexOf(from) + 1)) {
    steps.push([phase, at]);
    at += ANIMATION_MS[phase];
  }
  return steps;
}

interface Props {
  rank: number;
  className: string;
  skipCount: number;
  onDone: () => void;
  children: (shown: boolean) => ReactNode;
}

export function RevealStage({ rank, className, skipCount, onDone, children }: Props) {
  const [phase, setPhase] = useState<Phase>("dark");
  const stageRef = useRef<HTMLDivElement>(null);
  const introRef = useRef<HTMLDivElement>(null);
  const [moveTo, setMoveTo] = useState("");

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const skipCountAtStart = useRef(skipCount);

  const schedule = (steps: [Phase, number][]) => {
    timers.current.forEach(clearTimeout);
    timers.current = steps.map(([next, at]) => setTimeout(() => setPhase(next), at));
  };

  useEffect(() => {
    schedule(NORMAL_STEPS);
    return () => timers.current.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    if (skipCount === skipCountAtStart.current) return;
    if (phase === "dark" || phase === "intro") schedule(fastSteps(phase));
  }, [skipCount]);

  useLayoutEffect(() => {
    if (phase !== "move") return;
    const from = introRef.current?.getBoundingClientRect();
    const to = stageRef.current?.querySelector(".p-rank")?.getBoundingClientRect();
    if (!from || !to) return;
    const scale = to.height / from.height;
    setMoveTo(`translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${scale})`);
  }, [phase]);

  const shown = phase === "shown";

  useEffect(() => {
    if (shown) onDone();
  }, [shown]);

  return (
    <>
      <div ref={stageRef} className={`${className} stage ${shown ? "is-shown" : "is-hidden"}`}>
        {children(shown)}
      </div>
      {!shown && (
        <div className={`p-intro ${rank === 1 ? "gold" : ""}`}>
          <div
            ref={introRef}
            className={`p-rank p-intro-rank ${phase === "dark" ? "" : "on"}`}
            style={moveTo ? { transform: moveTo } : undefined}
          >
            {rank}<span>位</span>
          </div>
        </div>
      )}
    </>
  );
}
