import { useEffect, useState, type CSSProperties } from "react";
import { adminFrameUrl } from "../../api.ts";
import type { AlbumEntry, RankedTeam } from "../../../shared/types.ts";
import { RollingNumber } from "./RollingNumber.tsx";
import { PageNumber } from "./PageNumber.tsx";
import type { Page } from "./slides.ts";
import { frameTransitionName } from "./transition.ts";

const SCORE_START_MS = 900;

export const shortLabel = (label: string) => label.replace(/（.*）$/, "");

export function OthersSlide({ teams, entries, page }: { teams: RankedTeam[]; entries: AlbumEntry[]; page: Page }) {
  const [scoresShown, setScoresShown] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setScoresShown(true), SCORE_START_MS);
    return () => clearTimeout(id);
  }, []);

  const columns = entries.length;

  return (
    <div className="p-review p-others">
      <div className="p-kicker">{teams.map((t) => `チーム${t.letter}`).join("・")}の</div>
      <h1 className="p-review-title">ほかのアルバム<PageNumber page={page} /></h1>
      <div className="p-review-grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {entries.map(({ letter, album }, i) => {
          const frame = album.score.bestFrame ?? 1;
          return (
            <div key={album.id} className="p-review-card" style={{ "--d": `${0.2 + i * 0.15}s` } as CSSProperties}>
              {album.imagesDeleted ? (
                <div className="p-review-img" />
              ) : (
                <img
                  className="p-review-img"
                  src={adminFrameUrl(album.id, frame)}
                  style={{ viewTransitionName: frameTransitionName(album.id, frame) }}
                  alt=""
                />
              )}
              <div className="p-review-team">
                {teams.length > 1 && `チーム${letter} `}
                {shortLabel(album.label)}
              </div>
              <div className="p-review-score">
                <b><RollingNumber value={album.score.total ?? 0} start={scoresShown} /></b>点
                <span>伝わり{album.score.transfer}・絵{album.score.drawing}・変化{album.score.fun}</span>
              </div>
              {album.score.comment && <div className="p-other-comment">「{album.score.comment}」</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
