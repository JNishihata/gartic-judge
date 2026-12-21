import { MAX_DIFFICULTY } from "../shared/types.ts";

export function Stars({ value }: { value: number }) {
  return (
    <span className="stars" aria-label={`${value} / ${MAX_DIFFICULTY}`}>
      {"★".repeat(value)}
      <span className="stars-off">{"★".repeat(MAX_DIFFICULTY - value)}</span>
    </span>
  );
}
