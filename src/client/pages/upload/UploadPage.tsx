import { useCallback, useEffect, useRef, useState } from "react";
import { api, usePolling } from "../../api.ts";
import type { UploadTeamState } from "../../../shared/types.ts";
import { PromptSelect } from "../../PromptSelect.tsx";
import { ScoringNotes } from "../../ScoringNotes.tsx";
import { makeItems, uploadItem, type UploadItem } from "./uploader.ts";

const PARALLEL_UPLOADS = 2;

export function UploadPage({ token }: { token: string }) {
  const [state, setState] = useState<UploadTeamState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setState(await api<UploadTeamState>(`/api/u/${token}/state`));
      setLoadError(null);
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, [token]);

  usePolling(refresh, 3000);
  const queue = useUploadQueue(token, refresh);

  if (loadError && !state) return <div className="center-msg">{loadError}</div>;
  if (!state) return <div className="center-msg">読み込み中…</div>;

  return (
    <div className="upload">
      <header className="upload-head">
        <div className="team-badge">{state.letter}</div>
        <div>
          <div className="upload-title">チーム{state.letter} のアルバム提出</div>
          <div className="muted">ガーティックフォンで保存したアルバムを送ってください</div>
        </div>
      </header>

      {state.accepting ? <FilePickers onPick={queue.addFiles} /> : <div className="notice">アップロードの受付は終了しました。</div>}
      <SendingList items={queue.items} onRetry={queue.retry} />
      <SubmittedAlbums token={token} state={state} onChanged={refresh} />
      <details className="card notes-card">
        <summary>AI採点についての注意</summary>
        <ScoringNotes />
      </details>
    </div>
  );
}

function useUploadQueue(token: string, onUploaded: () => void) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const itemsRef = useRef<UploadItem[]>([]);
  const activeIds = useRef(new Set<string>());

  const replaceItems = (next: UploadItem[]) => {
    itemsRef.current = next;
    setItems(next);
  };
  const updateItem = (id: string, patch: Partial<UploadItem>) =>
    replaceItems(itemsRef.current.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  const startNext = () => {
    for (const item of itemsRef.current) {
      if (activeIds.current.size >= PARALLEL_UPLOADS) break;
      if (item.status !== "waiting" || activeIds.current.has(item.id)) continue;

      activeIds.current.add(item.id);
      uploadItem(token, item, (patch) => updateItem(item.id, patch)).finally(() => {
        activeIds.current.delete(item.id);
        onUploaded();
        startNext();
      });
    }
  };

  const addFiles = (files: File[], mode: "each" | "group") => {
    if (files.length === 0) return;
    const added = makeItems(token, files, files.length === 1 ? "each" : mode);
    replaceItems([...itemsRef.current, ...added]);
    startNext();
  };

  const retry = (id: string) => {
    updateItem(id, { status: "waiting", error: undefined });
    startNext();
  };

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (itemsRef.current.some((item) => item.status !== "done" && item.status !== "error")) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  return { items, addFiles, retry };
}

function FilePickers({ onPick }: { onPick: (files: File[], mode: "each" | "group") => void }) {
  const gifInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);

  const handle = (mode: "each" | "group") => (e: React.ChangeEvent<HTMLInputElement>) => {
    onPick(Array.from(e.target.files ?? []), mode);
    e.target.value = "";
  };

  return (
    <section className="card">
      <button className="btn big primary" onClick={() => gifInput.current?.click()}>
        GIFを選ぶ（1ファイル＝1アルバム・複数OK）
      </button>
      <button className="btn big" onClick={() => imageInput.current?.click()}>
        画像を選んで1つのアルバムにする
      </button>
      <p className="muted small">画像を選ぶときは、1つのアルバムの絵と文字を全部まとめて選んでください（ファイル名の順に並べます）。</p>
      <input ref={gifInput} type="file" accept="image/gif,.gif" multiple hidden onChange={handle("each")} />
      <input ref={imageInput} type="file" accept="image/*" multiple hidden onChange={handle("group")} />
    </section>
  );
}

function SendingList({ items, onRetry }: { items: UploadItem[]; onRetry: (id: string) => void }) {
  const sending = items.filter((item) => item.status !== "done");
  if (sending.length === 0) return null;
  const busy = sending.some((item) => item.status !== "error");

  return (
    <section className="card">
      <h2>送信中</h2>
      {busy && <p className="muted small">送り終わるまでこの画面を閉じないでください。電波が切れても自動で続きから送ります。</p>}
      {sending.map((item) => {
        const percent = Math.round((item.sent / item.file.size) * 100);
        return (
          <div key={item.id} className="send-row">
            <div className="send-name">
              {item.file.name}
              {item.partTotal > 1 && <span className="muted small">（{item.groupLabel} の {item.partIndex + 1}枚目）</span>}
            </div>
            <div className="bar"><div style={{ width: `${percent}%` }} /></div>
            <div className={`small ${item.status === "error" ? "err" : "muted"}`}>
              {item.status === "waiting" && "順番待ち"}
              {item.status === "uploading" && `${percent}%`}
              {(item.status === "retrying" || item.status === "error") && item.error}
            </div>
            {item.status === "error" && <button className="btn small" onClick={() => onRetry(item.id)}>再試行</button>}
          </div>
        );
      })}
    </section>
  );
}

function SubmittedAlbums({ token, state, onChanged }: { token: string; state: UploadTeamState; onChanged: () => void }) {
  const remove = async (albumId: number, label: string) => {
    if (!confirm(`「${label}」を削除しますか？`)) return;
    try {
      await api(`/api/u/${token}/albums/${albumId}`, { method: "DELETE" });
      onChanged();
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const setPrompt = async (albumId: number, promptId: number | null) => {
    try {
      await api(`/api/u/${token}/albums/${albumId}/prompt`, { method: "PUT", json: { promptId } });
      onChanged();
    } catch (e) {
      alert((e as Error).message);
    }
  };
  const missingPrompt = state.prompts.length > 0 && state.albums.some((a) => a.status === "ready" && a.promptId === null);

  return (
    <section className="card">
      {missingPrompt && <div className="notice">アルバムごとに「どのお題か」を選んでください。</div>}
      <h2>提出済みのアルバム（{state.albums.length}）</h2>
      {state.albums.length === 0 && <p className="muted">まだありません</p>}
      <div className="album-list">
        {state.albums.map((album) => (
          <div key={album.id} className="album-item">
            {album.status === "ready" ? (
              <img src={`/api/u/${token}/albums/${album.id}/frames/1`} alt="" loading="lazy" />
            ) : (
              <div className="thumb-ph">{album.status === "processing" ? "読み取り中…" : "エラー"}</div>
            )}
            <div className="album-meta">
              <div>{album.label}</div>
              <div className="muted small">
                {album.status === "ready" && `${album.frameCount}場面`}
                {album.status === "processing" && "場面を取り出しています"}
                {album.status === "error" && <span className="err">{album.error}</span>}
              </div>
              {state.prompts.length > 0 && album.status === "ready" && (
                <PromptSelect
                  prompts={state.prompts}
                  value={album.promptId}
                  disabled={!state.accepting}
                  onChange={(promptId) => setPrompt(album.id, promptId)}
                />
              )}
            </div>
            {state.accepting && <button className="btn small danger" onClick={() => remove(album.id, album.label)}>削除</button>}
          </div>
        ))}
      </div>
    </section>
  );
}
