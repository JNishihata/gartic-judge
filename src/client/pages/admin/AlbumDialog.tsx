import { useEffect, useState } from "react";
import { adminFrameUrl, api } from "../../api.ts";
import { MAX_POINTS, type Album } from "../../../shared/types.ts";
import { Stars } from "../../Stars.tsx";

interface AlbumDetail {
  album: Album;
  frames: { idx: number; width: number; height: number }[];
}

interface FormValues {
  transfer: string;
  drawing: string;
  fun: string;
  comment: string;
  bestFrame: string;
  bestMoment: string;
  firstPrompt: string;
  finalAnswer: string;
}

const toForm = (album: Album): FormValues => {
  const s = album.score;
  return {
    transfer: s.transfer?.toString() ?? "",
    drawing: s.drawing?.toString() ?? "",
    fun: s.fun?.toString() ?? "",
    comment: s.comment ?? "",
    bestFrame: String(s.bestFrame ?? 1),
    bestMoment: s.bestMoment ?? "",
    firstPrompt: s.firstPrompt ?? "",
    finalAnswer: s.finalAnswer ?? "",
  };
};

function pointsError(form: FormValues): string | null {
  for (const key of ["transfer", "drawing", "fun"] as const) {
    const value = Number(form[key]);
    if (form[key] === "" || !Number.isFinite(value) || value < 0 || value > MAX_POINTS[key]) {
      return `点数は 伝わり0〜${MAX_POINTS.transfer}・絵0〜${MAX_POINTS.drawing}・変化0〜${MAX_POINTS.fun} で入れてください`;
    }
  }
  return null;
}

export function AlbumDialog({ albumId, onClose }: { albumId: number; onClose: () => void }) {
  const [detail, setDetail] = useState<AlbumDetail | null>(null);
  const [form, setForm] = useState<FormValues | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    api<AlbumDetail>(`/api/admin/albums/${albumId}`).then((d) => {
      setDetail(d);
      setForm(toForm(d.album));
    });
  }, [albumId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!detail || !form) {
    return <div className="modal"><div className="modal-body">読み込み中…</div></div>;
  }

  const field = (key: keyof FormValues) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: e.target.value }),
  });
  const total = Number(form.transfer || 0) + Number(form.drawing || 0) + Number(form.fun || 0);

  const save = async () => {
    const error = pointsError(form);
    if (error) return setMessage(error);
    try {
      await api(`/api/admin/albums/${albumId}/score`, {
        method: "PUT",
        json: { ...form, transfer: Number(form.transfer), drawing: Number(form.drawing), fun: Number(form.fun), bestFrame: Number(form.bestFrame) },
      });
      onClose();
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  const remove = async () => {
    if (!confirm(`「${detail.album.label}」を削除しますか？`)) return;
    await api(`/api/admin/albums/${albumId}`, { method: "DELETE" });
    onClose();
  };

  return (
    <div className="modal" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-body">
        <div className="row spread">
          <h2>{detail.album.label}</h2>
          <button className="btn" onClick={onClose}>閉じる</button>
        </div>

        {detail.album.imagesDeleted ? (
          <p className="muted">画像は削除済みです</p>
        ) : (
          <div className="strip">
            {detail.frames.map(({ idx }) => {
              const selected = String(idx) === form.bestFrame;
              return (
                <button key={idx} className={`strip-item ${selected ? "sel" : ""}`} onClick={() => setForm({ ...form, bestFrame: String(idx) })} title="クリックで名場面に選ぶ">
                  <img src={adminFrameUrl(albumId, idx)} alt={`場面${idx}`} />
                  <span>場面{idx}{selected && " ★名場面"}</span>
                </button>
              );
            })}
          </div>
        )}

        {detail.album.score.error && <div className="notice err">{detail.album.score.error}</div>}

        <div className="form-grid">
          <label>伝わり（0〜{MAX_POINTS.transfer}）<input type="number" min={0} max={MAX_POINTS.transfer} {...field("transfer")} /></label>
          <label>絵の上手さ・工夫（0〜{MAX_POINTS.drawing}）<input type="number" min={0} max={MAX_POINTS.drawing} {...field("drawing")} /></label>
          <label>変化の面白さ（0〜{MAX_POINTS.fun}）<input type="number" min={0} max={MAX_POINTS.fun} {...field("fun")} /></label>
          <div className="total-box">
            合計 <b>{total}</b> 点
            {detail.album.score.difficulty !== null && (
              <div className="muted small">AIが判定したお題の難しさ <Stars value={detail.album.score.difficulty} /></div>
            )}
          </div>
          <label className="wide">一言コメント（発表で読み上げ）<textarea rows={2} {...field("comment")} /></label>
          <label className="wide">名場面の説明<input {...field("bestMoment")} /></label>
          <label>最初のお題<input {...field("firstPrompt")} /></label>
          <label>最後の説明<input {...field("finalAnswer")} /></label>
        </div>

        {message && <div className="err">{message}</div>}
        <div className="row spread">
          <button className="btn danger" onClick={remove}>アルバムを削除</button>
          <button className="btn primary" onClick={save}>この内容で保存</button>
        </div>
        <p className="muted small">保存すると「手で修正」扱いになり、「すべて採点し直す」でも上書きされません。</p>
      </div>
    </div>
  );
}
