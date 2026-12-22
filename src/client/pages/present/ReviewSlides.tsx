import { useEffect, useState, type CSSProperties } from "react";
import { adminFrameUrl } from "../../api.ts";
import { MAX_POINTS, type Album, type PromptReview } from "../../../shared/types.ts";
import { PageNumber } from "./PageNumber.tsx";
import type { Page } from "./slides.ts";
import { RollingNumber } from "./RollingNumber.tsx";

const SCORE_START_MS = 900;

export function ReviewTitleSlide({ count }: { count: number }) {
  return (
    <div className="p-center">
      <div className="p-kicker">順位発表の前に</div>
      <h1 className="p-title small">お題ごとの振り返り</h1>
      <div className="p-sub">同じお題でも、チームによってこんなに変わる！（全{count}お題）</div>
    </div>
  );
}

function lastDrawingFrame(album: Album) {
  if (album.frameCount < 2) return 1;
  return album.frameCount % 2 === 0 ? album.frameCount : album.frameCount - 1;
}

export function ReviewSlide({ review, page }: { review: PromptReview; page: Page }) {
  const [scoresShown, setScoresShown] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setScoresShown(true), SCORE_START_MS);
    return () => clearTimeout(id);
  }, []);

  const columns = review.entries.length;

  return (
    <div className="p-review">
      <div className="p-kicker">ラウンド{review.prompt.round}のお題</div>
      <h1 className="p-review-title">「{review.prompt.text}」<PageNumber page={page} /></h1>
      <div className="p-review-grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {review.entries.map(({ letter, album }, i) => (
          <div key={album.id} className="p-review-card" style={{ "--d": `${0.3 + i * 0.15}s` } as CSSProperties}>
            {album.imagesDeleted ? (
              <div className="p-review-img" />
            ) : (
              <img className="p-review-img" src={adminFrameUrl(album.id, lastDrawingFrame(album))} alt="" />
            )}
            <div className="p-review-team">チーム{letter}</div>
            <div className="p-review-answer">最後「{album.score.finalAnswer || "—"}」</div>
            <div className="p-review-score">
              <b><RollingNumber value={album.score.total ?? 0} start={scoresShown} /></b>点
              <span>伝わり {album.score.transfer ?? 0}/{MAX_POINTS.transfer}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
