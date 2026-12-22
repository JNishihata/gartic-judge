import logoUrl from "../../logo.svg";
import { useState } from "react";
import { api, usePolling } from "../../api.ts";
import type { AdminState, AuthMode } from "../../../shared/types.ts";
import { PrepTab } from "./PrepTab.tsx";
import { ScoreTab } from "./ScoreTab.tsx";
import { RankTab } from "./RankTab.tsx";
import { SettingsTab } from "./SettingsTab.tsx";
import { AlbumDialog } from "./AlbumDialog.tsx";

type Tab = "prep" | "score" | "rank" | "settings";

const TABS: { key: Tab; label: string }[] = [
  { key: "prep", label: "1. 準備" },
  { key: "score", label: "2. アップロード・採点" },
  { key: "rank", label: "3. 順位" },
  { key: "settings", label: "設定・データ" },
];

export type RunAction = (action: () => Promise<unknown>) => void;

export function AdminPage({ authMode }: { authMode: AuthMode }) {
  const [state, setState] = useState<AdminState | null>(null);
  const [tab, setTab] = useState<Tab>("score");
  const [openAlbumId, setOpenAlbumId] = useState<number | null>(null);
  const [error, setError] = useState("");

  const refresh = () =>
    api<AdminState>("/api/admin/state")
      .then((s) => {
        setState(s);
        setError("");
      })
      .catch((e: Error) => setError(e.message));

  usePolling(refresh, 2000);

  const run: RunAction = async (action) => {
    try {
      await action();
    } catch (e) {
      alert((e as Error).message);
    }
    refresh();
  };

  if (!state) return <div className="center-msg">{error || "読み込み中…"}</div>;

  return (
    <div className="admin">
      <Header state={state} authMode={authMode} run={run} />
      {state.scoringPaused && <PausedBanner run={run} />}
      {error && <div className="notice err">{error}</div>}

      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.key} className={tab === t.key ? "active" : ""} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </nav>

      {tab === "prep" && <PrepTab state={state} run={run} />}
      {tab === "score" && <ScoreTab state={state} run={run} onOpenAlbum={setOpenAlbumId} />}
      {tab === "rank" && <RankTab />}
      {tab === "settings" && <SettingsTab state={state} run={run} />}

      {openAlbumId !== null && (
        <AlbumDialog
          albumId={openAlbumId}
          onClose={() => {
            setOpenAlbumId(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}

function Header({ state, authMode, run }: { state: AdminState; authMode: AuthMode; run: RunAction }) {
  const t = state.totals;
  const logout = () =>
    run(async () => {
      await api("/api/admin/logout", { method: "POST" });
      location.reload();
    });

  return (
    <header className="admin-head">
      <h1 className="brand">
        <img src={logoUrl} alt="" />
        ガーティックフォン AI採点
      </h1>
      <div className="head-stats">
        <span>アルバム {t.albums}</span>
        <span>採点済み {t.scored}/{t.ready}</span>
        {t.running + t.queued > 0 && <span className="pill run">採点中 {t.running}・待ち {t.queued}</span>}
        {t.errors > 0 && <span className="pill errp">失敗 {t.errors}</span>}
        {state.uploadingCount > 0 && <span className="pill">送信中 {state.uploadingCount}</span>}
        <span className={`pill ${state.settings.scorer === "mock" ? "warn" : ""}`}>
          {state.settings.scorer === "mock" ? "テスト採点" : `Claude: ${state.settings.model}`}
        </span>
      </div>
      <div className="head-links">
        {!state.scoringPaused && (
          <button className="btn emergency" onClick={() => run(() => api("/api/admin/scoring/pause", { method: "POST" }))}>
            ⏹ 採点を緊急停止
          </button>
        )}
        <a className="btn" href="/present" target="_blank" rel="noreferrer">発表モードを開く</a>
        {authMode === "password" && <button className="btn" onClick={logout}>ログアウト</button>}
      </div>
    </header>
  );
}

function PausedBanner({ run }: { run: RunAction }) {
  return (
    <div className="notice err row spread">
      <span>
        <b>採点を緊急停止中です。</b>待ち・採点中だったものは取り消しました。再開するまで新しい採点は始まりません。
      </span>
      <button className="btn primary" onClick={() => run(() => api("/api/admin/scoring/resume", { method: "POST" }))}>
        採点を再開できるようにする
      </button>
    </div>
  );
}
