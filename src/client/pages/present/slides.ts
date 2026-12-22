import type { AlbumEntry, PromptReview, RankedTeam, Ranking } from "../../../shared/types.ts";

const OTHERS_PER_SLIDE = 3;
const REVIEWS_PER_SLIDE = 4;

export interface Page {
  number: number;
  total: number;
}

export type Slide =
  | { kind: "title" }
  | { kind: "reviewTitle" }
  | { kind: "review"; review: PromptReview; page: Page }
  | { kind: "rank"; teams: RankedTeam[] }
  | { kind: "others"; teams: RankedTeam[]; entries: AlbumEntry[]; page: Page }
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
    slides.push({ kind: "reviewTitle" }, ...ranking.promptReviews.flatMap(reviewSlides));
  }
  for (const rank of ranksLowToHigh) {
    if (rank !== 1) slides.push({ kind: "rank", teams: byRank.get(rank)! }, ...othersSlides(byRank.get(rank)!));
  }
  const winners = byRank.get(1);
  if (winners) slides.push({ kind: "drumroll" }, { kind: "winner", teams: winners }, ...othersSlides(winners));
  slides.push({ kind: "summary" });
  return slides;
}

function paginate(entries: AlbumEntry[], perSlide: number): { entries: AlbumEntry[]; page: Page }[] {
  const total = Math.ceil(entries.length / perSlide);
  return Array.from({ length: total }, (_, i) => ({
    entries: entries.slice(i * perSlide, (i + 1) * perSlide),
    page: { number: i + 1, total },
  }));
}

function reviewSlides(review: PromptReview): Slide[] {
  return paginate(review.entries, REVIEWS_PER_SLIDE).map(({ entries, page }) => ({ kind: "review", review: { ...review, entries }, page }));
}

function othersSlides(teams: RankedTeam[]): Slide[] {
  const entries = teams.flatMap((team) => team.others.map((album) => ({ letter: team.letter, album })));
  return paginate(entries, OTHERS_PER_SLIDE).map((slide) => ({ kind: "others", teams, ...slide }));
}

export function wasTieBroken(team: RankedTeam, allTeams: RankedTeam[]): boolean {
  return allTeams.some((other) => other.teamId !== team.teamId && other.average === team.average && other.rank !== team.rank);
}
