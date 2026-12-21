import { useCallback, useEffect, useMemo, useState } from "react";
import { adminFrameUrl, api } from "../../api.ts";
import type { Ranking } from "../../../shared/types.ts";
import { buildSlides } from "./slides.ts";
import { DrumrollSlide, RankSlide, SummarySlide, TitleSlide, WinnerSlide } from "./SlideViews.tsx";

const NEXT_KEYS = ["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"];
const PREV_KEYS = ["ArrowLeft", "ArrowUp", "PageUp", "Backspace"];

export function PresentPage() {
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [index, setIndex] = useState(0);
  const [toast, setToast] = useState("");

  const loadRanking = useCallback(async (keepPosition: boolean) => {
    const r = await api<Ranking>("/api/admin/ranking");
    setRanking(r);
    if (!keepPosition) setIndex(0);
    for (const team of r.teams) {
      if (team.best) new Image().src = adminFrameUrl(team.best.id, team.best.score.bestFrame ?? 1);
    }
  }, []);

  useEffect(() => {
    loadRanking(false);
  }, [loadRanking]);

  const slides = useMemo(() => (ranking ? buildSlides(ranking) : []), [ranking]);
  const goNext = useCallback(() => setIndex((i) => Math.min(i + 1, slides.length - 1)), [slides.length]);
  const goPrev = useCallback(() => setIndex((i) => Math.max(i - 1, 0)), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (NEXT_KEYS.includes(e.key)) {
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
  }, [goNext, goPrev, loadRanking]);

  if (!ranking) return <PresentMessage>読み込み中…</PresentMessage>;
  if (ranking.teams.length === 0) {
    return (
      <PresentMessage>
        まだ採点済みのチームがありません。<br />管理画面で採点してから R キーで更新してください。
      </PresentMessage>
    );
  }

  const slide = slides[Math.min(index, slides.length - 1)];
  return (
    <div className="present" onClick={goNext}>
      <div className="p-slide" key={index}>
        {slide.kind === "title" && <TitleSlide teamCount={ranking.teams.length} />}
        {slide.kind === "rank" && <RankSlide teams={slide.teams} allTeams={ranking.teams} />}
        {slide.kind === "drumroll" && <DrumrollSlide prizeText={ranking.prizeText} />}
        {slide.kind === "winner" && <WinnerSlide teams={slide.teams} allTeams={ranking.teams} prizeText={ranking.prizeText} />}
        {slide.kind === "summary" && <SummarySlide ranking={ranking} />}
      </div>
      <div className="p-hint">
        → / クリック：次へ　← ：戻る　F：全画面　R：点数を更新　（{index + 1}/{slides.length}）
      </div>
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
