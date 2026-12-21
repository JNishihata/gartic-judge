import { useState } from "react";
import { api } from "../../api.ts";
import type { Prompt } from "../../../shared/types.ts";
import type { RunAction } from "./AdminPage.tsx";

export function PromptEditor({ prompts, run }: { prompts: Prompt[]; run: RunAction }) {
  const savedRounds = prompts.map((p) => p.round);
  const [roundCount, setRoundCount] = useState(Math.max(1, ...savedRounds));
  const rounds = Array.from({ length: Math.max(roundCount, ...savedRounds) }, (_, i) => i + 1);

  return (
    <section className="card">
      <div className="row spread">
        <h2>共通のお題</h2>
        <button className="btn" onClick={() => setRoundCount(rounds.length + 1)}>＋ ラウンドを追加</button>
      </div>
      <p className="muted small">
        全チームで同じお題を使うときに登録します。参加者はアップロード画面で、アルバムごとにどのお題かを選びます。AIはこのお題を正解として伝わり度を判定し、発表ではお題ごとに全チームの結果を見比べます。使わない場合は空のままでかまいません。
      </p>
      {rounds.map((round) => (
        <RoundPrompts key={round} round={round} prompts={prompts.filter((p) => p.round === round)} run={run} />
      ))}
    </section>
  );
}

function RoundPrompts({ round, prompts, run }: { round: number; prompts: Prompt[]; run: RunAction }) {
  const [draft, setDraft] = useState("");

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    run(async () => {
      await api("/api/admin/prompts", { method: "POST", json: { round, text } });
      setDraft("");
    });
  };

  return (
    <div className="round-block">
      <h3>ラウンド{round}</h3>
      {prompts.map((prompt, i) => (
        <PromptRow key={prompt.id} number={i + 1} prompt={prompt} run={run} />
      ))}
      <div className="prompt-row">
        <span className="prompt-no">{prompts.length + 1}</span>
        <input
          value={draft}
          placeholder="お題を入力して Enter"
          maxLength={100}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && add()}
        />
        <button className="btn small" onClick={add} disabled={!draft.trim()}>追加</button>
      </div>
    </div>
  );
}

function PromptRow({ number, prompt, run }: { number: number; prompt: Prompt; run: RunAction }) {
  const [text, setText] = useState(prompt.text);

  const save = () => {
    const trimmed = text.trim();
    if (!trimmed || trimmed === prompt.text) {
      setText(prompt.text);
      return;
    }
    run(() => api(`/api/admin/prompts/${prompt.id}`, { method: "PUT", json: { round: prompt.round, text: trimmed } }));
  };

  const remove = () => {
    if (!confirm(`お題「${prompt.text}」を削除しますか？このお題を選んでいたアルバムは「未選択」に戻ります。`)) return;
    run(() => api(`/api/admin/prompts/${prompt.id}`, { method: "DELETE" }));
  };

  return (
    <div className="prompt-row">
      <span className="prompt-no">{number}</span>
      <input
        value={text}
        maxLength={100}
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && (e.target as HTMLInputElement).blur()}
      />
      <button className="btn small danger" onClick={remove}>削除</button>
    </div>
  );
}
