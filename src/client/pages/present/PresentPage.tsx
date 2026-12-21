import { useCallback, useEffect, useMemo, useState } from "react";
import { adminFrameUrl, api } from "../../api.ts";
import type { Ranking } from "../../../shared/types.ts";
import { buildSlides } from "./slides.ts";
import { Gallery } from "./Gallery.tsx";
import { ReviewSlide, ReviewTitleSlide } from "./ReviewSlides.tsx";
import { withTransition } from "./transition.ts";
import { DrumrollSlide, RankSlide, SummarySlide, TitleSlide, WinnerSlide } from "./SlideViews.tsx";

const NEXT_KEYS = ["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"];
const PREV_KEYS = ["ArrowLeft", "ArrowUp", "PageUp", "Backspace"];

export function PresentPage() {
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [index, setIndex] = useState(0);
  const [toast, setToast] = useState("");
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [skipCount, setSkipCount] = useState(0);
  const [revealedIndex, setRevealedIndex] = useState(-1);

  const loadRanking = useCallback(async (keepPosition: boolean) => {
    const r = await api<Ranking>("/api/admin/ranking");
    setRanking(r);
    if (!keepPosition) setIndex(0);
    for (const team of r.teams) {
      if (!team.best || team.best.imagesDeleted) continue;
      for (let idx = 1; idx <= team.best.frameCount; idx++) new Image().src = adminFrameUrl(team.best.id, idx);
    }
    for (const review of r.promptReviews) {
      for (const { album } of review.entries) {
        if (!album.imagesDeleted) new Image().src = adminFrameUrl(album.id, album.frameCount % 2 === 0 ? album.frameCount : Math.max(1, album.frameCount - 1));
      }
    }
  }, []);

  useEffect(() => {
    loadRanking(false);
  }, [loadRanking]);

  const slides = useMemo(() => (ranking ? buildSlides(ranking) : []), [ranking]);
  const goPrev = useCallback(() => setIndex((i) => Math.max(i - 1, 0)), []);
  const closeGallery = useCallback(() => withTransition(() => setGalleryOpen(false)), []);
  const markRevealed = useCallback(() => setRevealedIndex(index), [index]);
  const slide = slides[Math.min(index, slides.length - 1)];
  const slideTeams = slide && (slide.kind === "rank" || slide.kind === "winner") ? slide.teams : [];
  const revealing = slideTeams.length > 0 && revealedIndex !== index;

  useEffect(() => {
    setRevealedIndex(-1);
  }, [index]);

  const goNext = useCallback(() => {
    if (revealing) setSkipCount((n) => n + 1);
    else setIndex((i) => Math.min(i + 1, slides.length - 1));
  }, [revealing, slides.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (galleryOpen) return;
      if (e.key.toLowerCase() === "s") {
        if (slideTeams.length > 0) withTransition(() => setGalleryOpen(true));
      } else if (NEXT_KEYS.includes(e.key)) {
        e.preventDefault();
        goNext();
      } else if (PREV_KEYS.includes(e.key)) {
        e.preventDefault();
        goPrev();
      } else if (e.key === "Home") {
        setIndex(0);
      } else if (e.key.toLowerCase() === "f") {
        toggleFullscreen();
      } else if (e.key.toLowerCase() === "r") {
        loadRanking(true).then(() => {
          setToast("最新の点数に更新しました");
          setTimeout(() => setToast(""), 2000);
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev, loadRanking, galleryOpen, slideTeams.length]);

  if (!ranking) return <PresentMessage>読み込み中…</PresentMessage>;
  if (ranking.teams.length === 0) {
    return (
      <PresentMessage>
        まだ採点済みのチームがありません。<br />管理画面で採点してから R キーで更新してください。
      </PresentMessage>
    );
  }

  return (
    <div className={`present ${galleryOpen ? "gallery-open" : ""}`} onClick={goNext}>
      <div className="p-slide" key={index}>
        {slide.kind === "title" && <TitleSlide teamCount={ranking.teams.length} />}
        {slide.kind === "reviewTitle" && <ReviewTitleSlide count={ranking.promptReviews.length} />}
        {slide.kind === "review" && <ReviewSlide review={slide.review} />}
        {slide.kind === "rank" && <RankSlide teams={slide.teams} allTeams={ranking.teams} skipCount={skipCount} onRevealDone={markRevealed} />}
        {slide.kind === "drumroll" && <DrumrollSlide prizeText={ranking.prizeText} />}
        {slide.kind === "winner" && <WinnerSlide teams={slide.teams} allTeams={ranking.teams} prizeText={ranking.prizeText} skipCount={skipCount} onRevealDone={markRevealed} />}
        {slide.kind === "summary" && <SummarySlide ranking={ranking} />}
      </div>
      <div className="p-hint">
        → / クリック：次へ（演出中は待ち時間を飛ばす）　← ：戻る　{slideTeams.length > 0 && "S：絵の一覧　"}F：全画面　R：点数を更新　（{index + 1}/{slides.length}）
      </div>
      {galleryOpen && <Gallery teams={slideTeams} onClose={closeGallery} />}
      {toast && <div className="p-toast">{toast}</div>}
    </div>
  );
}

function PresentMessage({ children }: { children: React.ReactNode }) {
  return (
    <div className="present">
      <div className="p-center">{children}</div>
    </div>
  );
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
}
