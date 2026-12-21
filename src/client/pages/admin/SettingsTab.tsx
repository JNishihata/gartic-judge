import { useState } from "react";
import { api } from "../../api.ts";
import type { AdminState, Settings } from "../../../shared/types.ts";
import type { RunAction } from "./AdminPage.tsx";

export function SettingsTab({ state, run }: { state: AdminState; run: RunAction }) {
  return (
    <div className="tab-body">
      <ScoringSettings state={state} run={run} />
      <ExportSection />
      <TestModeSection run={run} />
      <CleanupSection run={run} />
    </div>
  );
}

function ScoringSettings({ state, run }: { state: AdminState; run: RunAction }) {
  const [s, setS] = useState<Settings>(state.settings);
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setS({ ...s, [key]: value });

  return (
    <section className="card">
      <h2>採点・発表の設定</h2>
      <div className="form-grid">
        <label>採点方法
          <select value={s.scorer} onChange={(e) => set("scorer", e.target.value as Settings["scorer"])}>
            <option value="claude">Claude API</option>
            <option value="mock">テスト採点（APIを使わない）</option>
          </select>
        </label>
        <label>モデル<input value={s.model} onChange={(e) => set("model", e.target.value)} /></label>
        <label>考える深さ（effort）
          <select value={s.effort} onChange={(e) => set("effort", e.target.value as Settings["effort"])}>
            <option value="low">low（速い・安い）</option>
            <option value="medium">medium（標準）</option>
            <option value="high">high（じっくり）</option>
          </select>
        </label>
        <label>同時に採点する数<input type="number" min={1} max={16} value={s.concurrency} onChange={(e) => set("concurrency", Number(e.target.value))} /></label>
        <label>テスト採点でわざと失敗させる割合<input type="number" min={0} max={1} step={0.05} value={s.mockFailRate} onChange={(e) => set("mockFailRate", Number(e.target.value))} /></label>
        <label className="wide">1位の賞品（発表で表示。空欄なら表示しない）
          <input value={s.prizeText} placeholder="例：景品をプレゼント！" onChange={(e) => set("prizeText", e.target.value)} />
        </label>
      </div>
      <div className="row">
        <button className="btn primary" onClick={() => run(() => api("/api/admin/settings", { method: "PUT", json: s }))}>設定を保存</button>
        <span className={`small ${state.hasApiKey ? "muted" : "err"}`}>APIキー：{state.hasApiKey ? "設定済み（サーバーの環境変数）" : "未設定"}</span>
      </div>
    </section>
  );
}

function ExportSection() {
  return (
    <section className="card">
      <h2>結果の書き出し</h2>
      <div className="row">
        <a className="btn" href="/api/admin/export.json">JSONで書き出す</a>
        <a className="btn" href="/api/admin/export.csv">CSVで書き出す（Excel用）</a>
      </div>
    </section>
  );
}

function TestModeSection({ run }: { run: RunAction }) {
  const [perTeam, setPerTeam] = useState("6");
  return (
    <section className="card">
      <h2>テストモード</h2>
      <p className="muted small">
        ダミーのアルバムGIFを各チームに入れて、採点から発表まで試せます。チームが無ければ4チーム作ります。本番の前に「アルバムをすべて削除」で消してください。
      </p>
      <div className="row">
        <label className="row">1チームあたり<input type="number" min={1} max={10} value={perTeam} onChange={(e) => setPerTeam(e.target.value)} style={{ width: 70 }} />件</label>
        <button className="btn primary" onClick={() => run(() => api("/api/admin/test/seed", { method: "POST", json: { albumsPerTeam: Number(perTeam) } }))}>
          ダミーアルバムを入れる
        </button>
        <a className="btn" href="/api/admin/test/sample.gif">ダミーGIFをダウンロード（スマホでアップロードを試す用）</a>
      </div>
    </section>
  );
}

function CleanupSection({ run }: { run: RunAction }) {
  const purgeImages = () => {
    if (!confirm("アップロードされた画像をすべて削除します。点数とコメントは残ります。元に戻せません。よろしいですか？")) return;
    run(() => api("/api/admin/purge-images", { method: "POST" }));
  };
  const resetAlbums = () => {
    if (!confirm("アルバム・画像・点数をすべて削除します（チームとURLは残ります）。元に戻せません。よろしいですか？")) return;
    run(() => api("/api/admin/reset-albums", { method: "POST" }));
  };

  return (
    <section className="card">
      <h2>片付け</h2>
      <div className="row">
        <button className="btn danger" onClick={purgeImages}>画像をすべて削除（点数は残す）</button>
        <button className="btn danger" onClick={resetAlbums}>アルバムをすべて削除</button>
      </div>
    </section>
  );
}
