import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { api } from "../../api.ts";
import type { AdminState, Team } from "../../../shared/types.ts";
import type { RunAction } from "./AdminPage.tsx";
import { PromptEditor } from "./PromptEditor.tsx";
import { ScoringNotes } from "../../ScoringNotes.tsx";

export const uploadUrl = (token: string) => `${location.origin}/u/${token}`;

const setAcceptingAll = (accepting: boolean) => api("/api/admin/teams/accepting", { method: "POST", json: { teamId: "all", accepting } });

export function PrepTab({ state, run }: { state: AdminState; run: RunAction }) {
  const [count, setCount] = useState(String(state.teams.length || 4));

  return (
    <div className="tab-body">
      <section className="card">
        <h2>はじめに参加者へ伝えること</h2>
        <p className="muted small">ゲームを始める前に読み上げてください。アップロード画面にも同じ内容が表示されます。</p>
        <ScoringNotes />
      </section>

      <section className="card">
        <h2>チーム数</h2>
        <div className="row">
          <input type="number" min={1} max={26} value={count} onChange={(e) => setCount(e.target.value)} style={{ width: 90 }} />
          <button className="btn primary" onClick={() => run(() => api("/api/admin/teams/count", { method: "POST", json: { count: Number(count) } }))}>
            このチーム数にする
          </button>
          <span className="muted">A, B, C… のチームができます</span>
        </div>
      </section>

      <PromptEditor prompts={state.prompts} run={run} />

      <section className="card">
        <div className="row spread">
          <h2>アップロード用URL</h2>
          <div className="row">
            <a className="btn" href="/admin/print" target="_blank" rel="noreferrer">QRコードを印刷</a>
            <button className="btn" onClick={() => run(() => setAcceptingAll(true))}>全チーム受付開始</button>
            <button className="btn danger" onClick={() => run(() => setAcceptingAll(false))}>全チーム受付終了</button>
          </div>
        </div>
        <p className="muted small">
          URLを知っている人は誰でもそのチームとしてアップロードできます。使い終わったら「受付終了」にするか、URLを作り直して無効にしてください。
        </p>
        <div className="team-grid">
          {state.teams.map((team) => (
            <TeamCard key={team.id} team={team} run={run} />
          ))}
        </div>
      </section>
    </div>
  );
}

function TeamCard({ team, run }: { team: Team; run: RunAction }) {
  const url = uploadUrl(team.token);
  const [qr, setQr] = useState("");

  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: 220 }).then(setQr);
  }, [url]);

  const toggleAccepting = () =>
    run(() => api("/api/admin/teams/accepting", { method: "POST", json: { teamId: team.id, accepting: !team.accepting } }));

  const regenerate = () => {
    if (!confirm(`チーム${team.letter}のURLを作り直しますか？今のURLとQRコードは使えなくなります。`)) return;
    run(() => api(`/api/admin/teams/${team.id}/regenerate`, { method: "POST" }));
  };

  return (
    <div className={`team-card ${team.accepting ? "" : "closed"}`}>
      <div className="team-badge">{team.letter}</div>
      {qr && <img src={qr} alt={`チーム${team.letter}のQRコード`} className="qr" />}
      <div className="url-box">
        <input readOnly value={url} onFocus={(e) => e.target.select()} />
        <button className="btn small" onClick={() => navigator.clipboard.writeText(url)}>コピー</button>
      </div>
      <div className="row">
        <span className={`pill ${team.accepting ? "ok" : "errp"}`}>{team.accepting ? "受付中" : "受付終了"}</span>
        <span className="muted small">アルバム {team.albums.length}</span>
      </div>
      <div className="row">
        <button className="btn small" onClick={toggleAccepting}>{team.accepting ? "受付終了" : "受付再開"}</button>
        <button className="btn small" onClick={regenerate}>URLを作り直す</button>
      </div>
    </div>
  );
}
