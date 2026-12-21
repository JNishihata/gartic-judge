import { adminFrameUrl } from "../../api.ts";
import { MAX_POINTS, type RankedTeam, type Ranking } from "../../../shared/types.ts";
import { Confetti } from "./Confetti.tsx";
import { wasTieBroken } from "./slides.ts";

export function TitleSlide({ teamCount }: { teamCount: number }) {
  return (
    <div className="p-center">
      <div className="p-kicker">ガーティックフォン チーム対抗戦</div>
      <h1 className="p-title">AI採点 結果発表</h1>
      <div className="p-sub">全{teamCount}チーム ／ 下位から発表します</div>
      <div className="p-criteria">
        <span>伝わり度 {MAX_POINTS.transfer}点</span>
        <span>絵の上手さ・工夫 {MAX_POINTS.drawing}点</span>
        <span>変化の面白さ {MAX_POINTS.fun}点</span>
      </div>
    </div>
  );
}

export function RankSlide({ teams, allTeams }: { teams: RankedTeam[]; allTeams: RankedTeam[] }) {
  return (
    <div className="p-rank-slide">
      {teams.length > 1 && <div className="p-tie">同率{teams[0].rank}位</div>}
      {teams.map((team) => (
        <TeamReveal key={team.teamId} team={team} allTeams={allTeams} />
      ))}
    </div>
  );
}

export function DrumrollSlide({ prizeText }: { prizeText: string }) {
  return (
    <div className="p-center drum">
      <div className="p-kicker">いよいよ…</div>
      <h1 className="p-title pulse">第1位は…？</h1>
      {prizeText && <div className="p-sub">1位のチームには {prizeText}</div>}
    </div>
  );
}

export function WinnerSlide({ teams, allTeams, prizeText }: { teams: RankedTeam[]; allTeams: RankedTeam[]; prizeText: string }) {
  return (
    <div className="p-winner">
      <Confetti />
      <div className="p-crown">👑 優勝 👑</div>
      {teams.length > 1 && <div className="p-tie">同率1位</div>}
      {teams.map((team) => (
        <TeamReveal key={team.teamId} team={team} allTeams={allTeams} isWinner />
      ))}
      {prizeText && <div className="p-prize">🎁 {prizeText} 🎁</div>}
    </div>
  );
}

export function SummarySlide({ ranking }: { ranking: Ranking }) {
  return (
    <div className="p-center">
      <h1 className="p-title small">最終結果</h1>
      <table className="p-summary">
        <tbody>
          {ranking.teams.map((team) => (
            <tr key={team.teamId} className={team.rank === 1 ? "first" : ""}>
              <td>{team.rank}位</td>
              <td>チーム{team.letter}</td>
              <td>
                {team.average.toFixed(1)}点
                {wasTieBroken(team, ranking.teams) && <span className="p-tie-mark">＊</span>}
              </td>
              <td>{team.rank === 1 && ranking.prizeText ? `🎁 ${ranking.prizeText}` : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {ranking.teams.some((team) => wasTieBroken(team, ranking.teams)) && (
        <div className="p-meta">＊同点のチームは、最高点のアルバムが高いほうを上位にしています</div>
      )}
      <div className="p-sub">みなさん、おつかれさまでした！</div>
    </div>
  );
}

function TeamReveal({ team, allTeams, isWinner = false }: { team: RankedTeam; allTeams: RankedTeam[]; isWinner?: boolean }) {
  const album = team.best;
  const score = album?.score;

  return (
    <div className={`p-team ${isWinner ? "winner" : ""}`}>
      <div className="p-team-left">
        <div className="p-rank">{team.rank}<span>位</span></div>
        <div className="p-team-name">チーム{team.letter}</div>
        <div className="p-avg">平均 <b>{team.average.toFixed(1)}</b> 点</div>
        <div className="p-meta">{team.scoredCount}アルバムの平均</div>
        {wasTieBroken(team, allTeams) && <div className="p-meta tie">同点のチームあり → 最高点のアルバムで順位を決定</div>}
        {score && (
          <div className="p-breakdown">
            <div><span>伝わり</span><b>{score.transfer}</b>/{MAX_POINTS.transfer}</div>
            <div><span>絵</span><b>{score.drawing}</b>/{MAX_POINTS.drawing}</div>
            <div><span>変化</span><b>{score.fun}</b>/{MAX_POINTS.fun}</div>
            <div className="p-best-total">代表アルバム <b>{score.total}</b>点</div>
          </div>
        )}
      </div>

      <div className="p-team-right">
        {album && !album.imagesDeleted && (
          <figure className="p-frame">
            <img src={adminFrameUrl(album.id, score?.bestFrame ?? 1)} alt="" />
            {score?.bestMoment && <figcaption>名場面：{score.bestMoment}</figcaption>}
          </figure>
        )}
        {score?.comment && <div className="p-comment">「{score.comment}」</div>}
        {score?.firstPrompt && (
          <div className="p-chain">お題「{score.firstPrompt}」 → 最後「{score.finalAnswer}」</div>
        )}
      </div>
    </div>
  );
}
