export type AlbumStatus = "processing" | "ready" | "error";

export type ScoreStatus = "idle" | "queued" | "running" | "done" | "error";

export type ScoreSource = "ai" | "mock" | "manual";

export type ScorerMode = "claude" | "mock";

export type Effort = "low" | "medium" | "high";

export type AuthMode = "cloudflare-access" | "password" | "none";

export const MAX_POINTS = { transfer: 50, drawing: 30, fun: 20 } as const;

export interface Score {
  status: ScoreStatus;
  transfer: number | null;
  drawing: number | null;
  fun: number | null;
  total: number | null;
  comment: string | null;
  bestFrame: number | null;
  bestMoment: string | null;
  firstPrompt: string | null;
  finalAnswer: string | null;
  source: ScoreSource | null;
  model: string | null;
  error: string | null;
  edited: boolean;
  inputTokens: number | null;
  outputTokens: number | null;
  updatedAt: string | null;
}

export interface Album {
  id: number;
  teamId: number;
  label: string;
  status: AlbumStatus;
  error: string | null;
  frameCount: number;
  imagesDeleted: boolean;
  createdAt: string;
  score: Score;
}

export interface Team {
  id: number;
  letter: string;
  token: string;
  accepting: boolean;
  albums: Album[];
}

export interface Settings {
  model: string;
  effort: Effort;
  concurrency: number;
  scorer: ScorerMode;
  mockFailRate: number;
  prizeText: string;
}

export interface AdminState {
  settings: Settings;
  hasApiKey: boolean;
  authMode: AuthMode;
  teams: Team[];
  totals: {
    albums: number;
    ready: number;
    processing: number;
    scored: number;
    running: number;
    queued: number;
    errors: number;
  };
  uploadingCount: number;
  scoringPaused: boolean;
}

export interface RankedTeam {
  rank: number;
  teamId: number;
  letter: string;
  average: number;
  scoredCount: number;
  albumCount: number;
  best: Album | null;
  totals: number[];
}

export interface Ranking {
  teams: RankedTeam[];
  unscoredTeams: { teamId: number; letter: string; albumCount: number }[];
  prizeText: string;
  generatedAt: string;
}

export interface UploadTeamState {
  letter: string;
  accepting: boolean;
  albums: Pick<Album, "id" | "label" | "status" | "error" | "frameCount" | "createdAt">[];
}

export interface UploadProgress {
  id: string;
  received: number;
  done: boolean;
}
