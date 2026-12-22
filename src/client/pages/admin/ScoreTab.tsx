import { adminFrameUrl, api } from "../../api.ts";
import type { AdminState, Album, Prompt, Team } from "../../../shared/types.ts";
import { PromptSelect } from "../../PromptSelect.tsx";
import { Stars } from "../../Stars.tsx";
import type { RunAction } from "./AdminPage.tsx";

type ScoreMode = "pending" | "errors" | "all";

export function ScoreTab({ state, run, onOpenAlbum }: { state: AdminState; run: RunAction; onOpenAlbum: (id: number) => void }) {
  const t = state.totals;
  const percent = t.ready ? Math.round((t.scored / t.ready) * 100) : 0;

  const startScoring = (mode: ScoreMode) => run(() => api("/api/admin/score", { method: "POST", json: { mode } }));
  const rescoreAll = () => {
    if (confirm("手で直したもの以外をすべて採点し直しますか？（API料金がかかります）")) startScoring("all");
  };
  const rescore = (ids: number[]) => run(() => api("/api/admin/score", { method: "POST", json: { mode: "ids", ids } }));
  const outdated = state.teams.flatMap((team) => team.albums).filter((a) => a.needsRescore);
  const outdatedByAi = outdated.filter((a) => !a.score.edited).map((a) => a.id);
  const cancel = (ids: number[] | "all") => run(() => api("/api/admin/score/cancel", { method: "POST", json: { ids } }));
  const setPrompt = (albumId: number, promptId: number | null) =>
    run(() => api(`/api/admin/albums/${albumId}/prompt`, { method: "PUT", json: { promptId } }));
  const paused = state.scoringPaused;
  const inProgress = t.running + t.queued > 0;

  return (
    <div className="tab-body">
      <section className="card">
        <div className="row spread">
          <h2>AI採点</h2>
          <div className="row">
            <button className="btn primary" onClick={() => startScoring("pending")} disabled={paused}>未採点をすべて採点</button>
            <button className="btn" onClick={() => startScoring("errors")} disabled={paused || t.errors === 0}>失敗したものを再試行</button>
            <button className="btn" onClick={rescoreAll} disabled={paused}>すべて採点し直す</button>
            <button className="btn danger" onClick={() => cancel("all")} disabled={!inProgress}>待ち・採点中をすべて取り消す</button>
          </div>
        </div>
        <div className="bar big"><div style={{ width: `${percent}%` }} /></div>
        <div className="muted small">
          {t.scored}/{t.ready} 件採点済み（{percent}%）
          {t.processing > 0 && ` ・場面の取り出し中 ${t.processing}`}
          {t.running + t.queued > 0 && ` ・採点中 ${t.running}・待ち ${t.queued}`}
        </div>
        {outdated.length > 0 && (
          <div className="notice row spread">
            <span>
              採点した後でお題が変わったアルバムが{outdated.length}件あります。点数は前のお題のままです。
              {outdatedByAi.length < outdated.length && "手で直したアルバムは、「再採点」か「詳細・修正」で1件ずつ確認してください。"}
            </span>
            {outdatedByAi.length > 0 && (
              <button className="btn" onClick={() => rescore(outdatedByAi)} disabled={paused}>{outdatedByAi.length}件を採点し直す</button>
            )}
          </div>
        )}
        {state.settings.scorer === "claude" && !state.hasApiKey && (
          <div className="notice err">
            ANTHROPIC_API_KEY が設定されていません。設定タブでテスト採点に切り替えるか、各アルバムの「詳細・修正」から手で点数を入れてください。
          </div>
        )}
      </section>

      {state.teams.map((team) => (
        <TeamSection
          key={team.id}
          team={team}
          prompts={state.prompts}
          paused={paused}
          onOpenAlbum={onOpenAlbum}
          onRescore={(id) => rescore([id])}
          onCancel={(id) => cancel([id])}
          onSetPrompt={setPrompt}
        />
      ))}
    </div>
  );
}

interface TeamSectionProps {
  team: Team;
  prompts: Prompt[];
  paused: boolean;
  onOpenAlbum: (id: number) => void;
  onRescore: (id: number) => void;
  onCancel: (id: number) => void;
  onSetPrompt: (albumId: number, promptId: number | null) => void;
}

function TeamSection({ team, prompts, paused, onOpenAlbum, onRescore, onCancel, onSetPrompt }: TeamSectionProps) {
  const scored = team.albums.filter((a) => a.score.status === "done" && a.score.total !== null);
  const average = scored.length ? (scored.reduce((sum, a) => sum + a.score.total!, 0) / scored.length).toFixed(1) : "—";

  return (
    <section className="card">
      <div className="row spread">
        <h2>
          チーム{team.letter}
          <span className="muted small">　アルバム {team.albums.length}・採点済み {scored.length}・平均 {average}点</span>
        </h2>
        {!team.accepting && <span className="pill errp">受付終了</span>}
      </div>
      {team.albums.length === 0 && <p className="muted">まだアップロードがありません</p>}
      <table className="albums">
        <tbody>
          {team.albums.map((album) => (
            <AlbumRow
              key={album.id}
              album={album}
              prompts={prompts}
              paused={paused}
              onOpen={() => onOpenAlbum(album.id)}
              onRescore={() => onRescore(album.id)}
              onCancel={() => onCancel(album.id)}
              onSetPrompt={(promptId) => onSetPrompt(album.id, promptId)}
            />
          ))}
        </tbody>
      </table>
    </section>
  );
}

interface AlbumRowProps {
  album: Album;
  prompts: Prompt[];
  paused: boolean;
  onOpen: () => void;
  onRescore: () => void;
  onCancel: () => void;
  onSetPrompt: (promptId: number | null) => void;
}

function AlbumRow({ album, prompts, paused, onOpen, onRescore, onCancel, onSetPrompt }: AlbumRowProps) {
  const s = album.score;
  const canScore = !paused && album.status === "ready" && (s.status === "idle" || s.status === "done" || s.status === "error");
  const canCancel = s.status === "queued" || s.status === "running";

  return (
    <tr>
      <td className="thumb-cell">
        {album.status === "ready" && !album.imagesDeleted ? <img src={adminFrameUrl(album.id, s.bestFrame ?? 1)} alt="" loading="lazy" /> : <div className="thumb-ph small" />}
      </td>
      <td>
        <div>{album.label}</div>
        <div className="muted small">{album.frameCount}場面</div>
        {prompts.length > 0 && <PromptSelect prompts={prompts} value={album.promptId} onChange={onSetPrompt} />}
      </td>
      <td>
        <StatusPill album={album} />
        {album.needsRescore && <div className="pill warn">お題が変わりました</div>}
      </td>
      <td className="score-cell">
        {s.total === null ? "—" : (
          <>
            <b className="total">{s.total}</b>
            <span className="muted small"> 伝{s.transfer}・絵{s.drawing}・変{s.fun}</span>
            {s.difficulty !== null && <div className="muted small">お題の難しさ <Stars value={s.difficulty} /></div>}
          </>
        )}
      </td>
      <td className="comment-cell">
        {s.status === "error" ? <span className="err small">{s.error}</span> : <span className="small">{s.comment}</span>}
      </td>
      <td className="actions">
        <button className="btn small" onClick={onOpen}>詳細・修正</button>
        {canScore && <button className="btn small" onClick={onRescore}>{s.status === "idle" ? "採点" : "再採点"}</button>}
        {canCancel && <button className="btn small danger" onClick={onCancel}>取り消す</button>}
      </td>
    </tr>
  );
}

function StatusPill({ album }: { album: Album }) {
  if (album.status === "processing") return <span className="pill">取り出し中</span>;
  if (album.status === "error") return <span className="pill errp">読み取り失敗</span>;

  const s = album.score;
  switch (s.status) {
    case "done": {
      const label = s.source === "manual" ? "手入力" : s.edited ? "採点済み（修正）" : s.source === "mock" ? "テスト採点" : "AI採点";
      return <span className="pill ok">{label}</span>;
    }
    case "running":
      return <span className="pill run">採点中</span>;
    case "queued":
      return <span className="pill">待ち</span>;
    case "error":
      return <span className="pill errp">失敗</span>;
    default:
      return <span className="pill">未採点</span>;
  }
}
