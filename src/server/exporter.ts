import type { Ranking, Settings, Team } from "../shared/types.ts";

export function resultsAsJson(teams: Team[], ranking: Ranking, settings: Settings) {
  return {
    exportedAt: new Date().toISOString(),
    settings,
    ranking: ranking.teams.map((t) => ({
      rank: t.rank,
      team: t.letter,
      average: t.average,
      scoredCount: t.scoredCount,
      albumCount: t.albumCount,
      bestAlbumId: t.best?.id ?? null,
    })),
    teams: teams.map((t) => ({
      team: t.letter,
      albums: t.albums.map((a) => ({ id: a.id, label: a.label, frameCount: a.frameCount, promptId: a.promptId, ...a.score })),
    })),
  };
}

const CSV_HEADER = [
  "チーム", "チーム順位", "チーム平均", "アルバムID", "アルバム",
  "伝わり(50)", "絵(30)", "変化(20)", "合計", "お題の難しさ(5)", "コメント", "名場面", "名場面の説明",
  "最初のお題", "最後の説明", "採点方法", "モデル", "手修正",
];

export function resultsAsCsv(teams: Team[], ranking: Ranking): string {
  const rankByTeam = new Map(ranking.teams.map((t) => [t.teamId, t]));
  const rows: string[][] = [CSV_HEADER];

  for (const team of teams) {
    const ranked = rankByTeam.get(team.id);
    for (const album of team.albums) {
      const s = album.score;
      rows.push([
        team.letter, ranked?.rank, ranked?.average, album.id, album.label,
        s.transfer, s.drawing, s.fun, s.total, s.difficulty, s.comment, s.bestFrame, s.bestMoment,
        s.firstPrompt, s.finalAnswer, s.source, s.model, s.edited ? "はい" : "",
      ].map((v) => (v === null || v === undefined ? "" : String(v))));
    }
  }

  const quote = (v: string) => `"${v.replace(/"/g, '""')}"`;
  return "\uFEFF" + rows.map((row) => row.map(quote).join(",")).join("\r\n") + "\r\n";
}
