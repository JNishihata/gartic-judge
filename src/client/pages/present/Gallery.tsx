import { useEffect, useState } from "react";
import { adminFrameUrl } from "../../api.ts";
import type { RankedTeam } from "../../../shared/types.ts";
import { frameTransitionName, withTransition } from "./transition.ts";

const COLUMNS = 4;

interface Item {
  albumId: number;
  idx: number;
  label: string;
  isBest: boolean;
}

function buildItems(teams: RankedTeam[]): Item[] {
  return teams.flatMap((team) => {
    const album = team.best;
    if (!album || album.imagesDeleted) return [];
    return Array.from({ length: album.frameCount }, (_, i) => ({
      albumId: album.id,
      idx: i + 1,
      label: `${teams.length > 1 ? `チーム${team.letter} ` : ""}場面${i + 1}`,
      isBest: album.score.bestFrame === i + 1,
    }));
  });
}

export function Gallery({ teams, onClose }: { teams: RankedTeam[]; onClose: () => void }) {
  const items = buildItems(teams);
  const [selected, setSelected] = useState(0);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    const move = (delta: number) => setSelected((i) => Math.min(Math.max(i + delta, 0), items.length - 1));
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === "arrowright") move(1);
      else if (key === "arrowleft") move(-1);
      else if (key === "arrowdown" && !zoomed) move(COLUMNS);
      else if (key === "arrowup" && !zoomed) move(-COLUMNS);
      else if (key === "enter" || key === " ") withTransition(() => setZoomed((z) => !z));
      else if (zoomed && (key === "escape" || key === "backspace")) withTransition(() => setZoomed(false));
      else if (key === "escape" || key === "backspace" || key === "s") onClose();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items.length, zoomed, onClose]);

  useEffect(() => {
    document.querySelector(".g-item.sel")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);

  const title = teams.map((t) => `チーム${t.letter}`).join("・");
  const item = items[selected];

  return (
    <div className="gallery" onClick={(e) => e.stopPropagation()}>
      {items.length === 0 ? (
        <div className="p-center">このチームの絵はありません（S で戻る）</div>
      ) : zoomed && item ? (
        <div className="g-zoom" onClick={() => withTransition(() => setZoomed(false))}>
          <img
            src={adminFrameUrl(item.albumId, item.idx)}
            style={{ viewTransitionName: frameTransitionName(item.albumId, item.idx) }}
            alt=""
          />
          <div className="g-zoom-caption">
            {item.label}{item.isBest && " ★ 名場面"}　（{selected + 1} / {items.length}）
          </div>
        </div>
      ) : (
        <>
          <div className="g-head">{title} の代表アルバム</div>
          <div className="g-grid">
            {items.map((it, i) => (
              <button
                key={`${it.albumId}-${it.idx}`}
                className={`g-item ${i === selected ? "sel" : ""}`}
                onClick={() =>
                  withTransition(() => {
                    setSelected(i);
                    setZoomed(true);
                  })
                }
              >
                <img
                  src={adminFrameUrl(it.albumId, it.idx)}
                  style={{ viewTransitionName: frameTransitionName(it.albumId, it.idx) }}
                  alt=""
                />
                <span>{it.label}{it.isBest && " ★"}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <div className="p-hint">矢印：絵を選ぶ　Enter：全画面で見る／戻す　Esc・S：一覧を閉じる</div>
    </div>
  );
}
