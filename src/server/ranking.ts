import type { Album, Prompt, PromptReview, RankedTeam, Ranking, Team } from "../shared/types.ts";

const isScored = (a: Album) => a.score.status === "done" && a.score.total !== null;

function compareTotals(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (b[i] ?? -1) - (a[i] ?? -1);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function computeRanking(teams: Team[], prompts: Prompt[], prizeText: string): Ranking {
  const candidates: Omit<RankedTeam, "rank">[] = [];
  const unscoredTeams: Ranking["unscoredTeams"] = [];

  for (const team of teams) {
    const scored = team.albums.filter(isScored);
    if (scored.length === 0) {
      unscoredTeams.push({ teamId: team.id, letter: team.letter, albumCount: team.albums.length });
      continue;
    }
    const totals = scored.map((a) => a.score.total!).sort((a, b) => b - a);
    const average = Math.round((totals.reduce((sum, v) => sum + v, 0) / totals.length) * 10) / 10;
    const [best, ...others] = [...scored].sort((a, b) => b.score.total! - a.score.total! || a.id - b.id);
    candidates.push({ teamId: team.id, letter: team.letter, average, scoredCount: scored.length, albumCount: team.albums.length, best, others, totals });
  }

  candidates.sort((a, b) => b.average - a.average || compareTotals(a.totals, b.totals) || a.letter.localeCompare(b.letter));

  const ranked: RankedTeam[] = [];
  candidates.forEach((team, i) => {
    const prev = ranked[i - 1];
    const tied = prev !== undefined && prev.average === team.average && compareTotals(prev.totals, team.totals) === 0;
    ranked.push({ ...team, rank: tied ? prev.rank : i + 1 });
  });

  return { teams: ranked, promptReviews: buildPromptReviews(teams, prompts), unscoredTeams, prizeText, generatedAt: new Date().toISOString() };
}

function buildPromptReviews(teams: Team[], prompts: Prompt[]): PromptReview[] {
  const reviews: PromptReview[] = [];
  for (const prompt of prompts) {
    const entries = teams.flatMap((team) =>
      team.albums.filter((a) => a.promptId === prompt.id && isScored(a)).map((album) => ({ letter: team.letter, album })),
    );
    if (entries.length > 0) reviews.push({ prompt, entries });
  }
  return reviews;
}
