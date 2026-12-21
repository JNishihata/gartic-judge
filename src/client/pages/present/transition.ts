import { flushSync } from "react-dom";

export const frameTransitionName = (albumId: number, idx: number) => `frame-${albumId}-${idx}`;

export function withTransition(update: () => void) {
  if (!document.startViewTransition) {
    update();
    return;
  }
  document.startViewTransition(() => flushSync(update));
}
