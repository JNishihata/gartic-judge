import logoUrl from "../../logo.svg";
import type { CSSProperties } from "react";
import { MAX_POINTS, type RankedTeam, type Ranking } from "../../../shared/types.ts";
import { Confetti } from "./Confetti.tsx";
import { FrameSlideshow } from "./FrameSlideshow.tsx";
import { Stars } from "../../Stars.tsx";
import { RevealStage } from "./RevealStage.tsx";
import { RollingNumber } from "./RollingNumber.tsx";
import { wasTieBroken } from "./slides.ts";

export function TitleSlide({ teamCount }: { teamCount: number }) {
  return (
    <div className="p-center">
      <img className="p-logo" src={logoUrl} alt="" />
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

interface RankSlideProps {
  teams: RankedTeam[];
  allTeams: RankedTeam[];
  skipCount: number;
  onRevealDone: () => void;
}

export function RankSlide({ teams, allTeams, skipCount, onRevealDone }: RankSlideProps) {
  return (
    <RevealStage rank={teams[0].rank} className="p-rank-slide" skipCount={skipCount} onDone={onRevealDone}>
      {(shown) => (
        <>
          {teams.length > 1 && <div className="p-tie reveal">同率{teams[0].rank}位</div>}
          {teams.map((team) => (
            <TeamReveal key={team.teamId} team={team} allTeams={allTeams} shown={shown} />
          ))}
        </>
      )}
    </RevealStage>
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

interface WinnerSlideProps {
  teams: RankedTeam[];
  allTeams: RankedTeam[];
  prizeText: string;
  skipCount: number;
  onRevealDone: () => void;
}

export function WinnerSlide({ teams, allTeams, prizeText, skipCount, onRevealDone }: WinnerSlideProps) {
  return (
    <RevealStage rank={1} className="p-winner" skipCount={skipCount} onDone={onRevealDone}>
      {(shown) => (
        <>
          {shown && <Confetti />}
          <div className="p-crown">👑 優勝 👑</div>
          {teams.length > 1 && <div className="p-tie reveal">同率1位</div>}
          {teams.map((team) => (
            <TeamReveal key={team.teamId} team={team} allTeams={allTeams} shown={shown} isWinner />
          ))}
          {prizeText && <div className="p-prize">🎁 {prizeText} 🎁</div>}
        </>
      )}
    </RevealStage>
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

interface TeamRevealProps {
  team: RankedTeam;
  allTeams: RankedTeam[];
  shown: boolean;
  isWinner?: boolean;
}

const delay = (seconds: number) => ({ "--d": `${seconds}s` }) as CSSProperties;

function TeamReveal({ team, allTeams, shown, isWinner = false }: TeamRevealProps) {
  const album = team.best;
  const score = album?.score;

  return (
    <div className={`p-team ${isWinner ? "winner" : ""}`}>
      <div className="p-team-left">
        <div className="p-rank">{team.rank}<span>位</span></div>
        <div className="p-team-name reveal" style={delay(0)}>チーム{team.letter}</div>
        <div className="p-avg reveal" style={delay(0.15)}>
          平均 <b><RollingNumber value={team.average} decimals={1} start={shown} duration={2200} /></b> 点
        </div>
        <div className="p-meta reveal" style={delay(0.25)}>{team.scoredCount}アルバムの平均</div>
        {wasTieBroken(team, allTeams) && (
          <div className="p-meta tie reveal" style={delay(0.3)}>同点のチームあり → 最高点のアルバムで順位を決定</div>
        )}
        {score && (
          <div className="p-breakdown reveal" style={delay(0.35)}>
            <div><span>伝わり</span><b><RollingNumber value={score.transfer ?? 0} start={shown} /></b>/{MAX_POINTS.transfer}</div>
            <div><span>絵</span><b><RollingNumber value={score.drawing ?? 0} start={shown} /></b>/{MAX_POINTS.drawing}</div>
            <div><span>変化</span><b><RollingNumber value={score.fun ?? 0} start={shown} /></b>/{MAX_POINTS.fun}</div>
            <div className="p-best-total">代表アルバム <b><RollingNumber value={score.total ?? 0} start={shown} duration={1800} /></b>点</div>
            {score.difficulty !== null && <div className="p-best-total">お題の難しさ <Stars value={score.difficulty} /></div>}
          </div>
        )}
      </div>

      <div className="p-team-right">
        {album && !album.imagesDeleted && (
          <div className="reveal" style={delay(0.2)}>
            <FrameSlideshow album={album} playing={shown} />
          </div>
        )}
        {score?.comment && <div className="p-comment reveal" style={delay(0.45)}>「{score.comment}」</div>}
        {score?.firstPrompt && (
          <div className="p-chain reveal" style={delay(0.55)}>お題「{score.firstPrompt}」 → 最後「{score.finalAnswer}」</div>
        )}
      </div>
    </div>
  );
}
