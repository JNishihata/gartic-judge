import { useState } from "react";
import { api, usePolling } from "../../api.ts";
import type { Ranking } from "../../../shared/types.ts";

export function RankTab() {
  const [ranking, setRanking] = useState<Ranking | null>(null);
  usePolling(() => api<Ranking>("/api/admin/ranking").then(setRanking), 3000);

  if (!ranking) return <div className="tab-body">読み込み中…</div>;

  return (
    <div className="tab-body">
      <section className="card">
        <div className="row spread">
          <h2>現在の順位</h2>
          <a className="btn primary" href="/present" target="_blank" rel="noreferrer">発表モードを開く</a>
        </div>
        <table className="rank-table">
          <thead>
            <tr><th>順位</th><th>チーム</th><th>平均点</th><th>採点済み/アルバム</th><th>最高点</th><th>代表アルバムのコメント</th></tr>
          </thead>
          <tbody>
            {ranking.teams.map((t) => (
              <tr key={t.teamId}>
                <td><b>{t.rank}位</b></td>
                <td>チーム{t.letter}</td>
                <td><b>{t.average.toFixed(1)}</b></td>
                <td>
                  {t.scoredCount}/{t.albumCount}
                  {t.scoredCount < t.albumCount && <span className="err small"> 未採点あり</span>}
                </td>
                <td>{t.totals[0]}</td>
                <td className="small">{t.best?.score.comment}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {ranking.unscoredTeams.length > 0 && (
          <p className="err small">採点済みアルバムがないチーム：{ranking.unscoredTeams.map((t) => t.letter).join("、")}（発表には出ません）</p>
        )}
        <p className="muted small">平均点が同じときは、最高点のアルバムが高いチームを上にします（それも同じなら2番目に高いアルバムで比べます）。</p>
      </section>
    </div>
  );
}
