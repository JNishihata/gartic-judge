import { useEffect, useState } from "react";
import { adminFrameUrl } from "../../api.ts";
import type { Album } from "../../../shared/types.ts";
import { frameTransitionName } from "./transition.ts";

const INTERVAL_MS = 2600;

export function FrameSlideshow({ album, playing }: { album: Album; playing: boolean }) {
  const count = Math.max(1, album.frameCount);
  const bestFrame = album.score.bestFrame ?? 1;
  const [current, setCurrent] = useState(1);

  useEffect(() => {
    if (!playing || count <= 1) return;
    const id = setInterval(() => setCurrent((i) => (i % count) + 1), INTERVAL_MS);
    return () => clearInterval(id);
  }, [playing, count]);

  const frames = Array.from({ length: count }, (_, i) => i + 1);

  return (
    <figure className="p-frame">
      <div className="p-frame-stage">
        {frames.map((idx) => (
          <img
            key={idx}
            className={idx === current ? "on" : ""}
            src={adminFrameUrl(album.id, idx)}
            style={{ viewTransitionName: frameTransitionName(album.id, idx) }}
            alt=""
          />
        ))}
      </div>
      <div className="p-frame-progress">
        {frames.map((idx) => (
          <span key={idx} className={`${idx < current ? "done" : ""} ${idx === current ? "now" : ""}`} />
        ))}
      </div>
      <figcaption>
        <span>場面 {current} / {count}</span>
        {current === bestFrame && <span className="p-best-tag">★ 名場面{album.score.bestMoment ? `：${album.score.bestMoment}` : ""}</span>}
      </figcaption>
    </figure>
  );
}
