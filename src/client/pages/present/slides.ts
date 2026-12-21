import type { PromptReview, RankedTeam, Ranking } from "../../../shared/types.ts";

export type Slide =
  | { kind: "title" }
  | { kind: "reviewTitle" }
  | { kind: "review"; review: PromptReview }
  | { kind: "rank"; teams: RankedTeam[] }
  | { kind: "others"; teams: RankedTeam[] }
  | { kind: "drumroll" }
  | { kind: "winner"; teams: RankedTeam[] }
  | { kind: "summary" };

export function buildSlides(ranking: Ranking): Slide[] {
  const byRank = new Map<number, RankedTeam[]>();
  for (const team of ranking.teams) {
    byRank.set(team.rank, [...(byRank.get(team.rank) ?? []), team]);
  }
  const ranksLowToHigh = [...byRank.keys()].sort((a, b) => b - a);

  const slides: Slide[] = [{ kind: "title" }];
  if (ranking.promptReviews.length > 0) {
    slides.push({ kind: "reviewTitle" }, ...ranking.promptReviews.map((review) => ({ kind: "review" as const, review })));
  }
  for (const rank of ranksLowToHigh) {
    if (rank !== 1) slides.push({ kind: "rank", teams: byRank.get(rank)! }, ...othersSlide(byRank.get(rank)!));
  }
  const winners = byRank.get(1);
  if (winners) slides.push({ kind: "drumroll" }, { kind: "winner", teams: winners }, ...othersSlide(winners));
  slides.push({ kind: "summary" });
  return slides;
}

function othersSlide(teams: RankedTeam[]): Slide[] {
  return teams.some((team) => team.others.length > 0) ? [{ kind: "others", teams }] : [];
}

export function wasTieBroken(team: RankedTeam, allTeams: RankedTeam[]): boolean {
  return allTeams.some((other) => other.teamId !== team.teamId && other.average === team.average && other.rank !== team.rank);
}
