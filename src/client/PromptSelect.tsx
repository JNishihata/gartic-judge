import type { Prompt } from "../shared/types.ts";

interface Props {
  prompts: Prompt[];
  value: number | null;
  onChange: (promptId: number | null) => void;
  disabled?: boolean;
}

export function PromptSelect({ prompts, value, onChange, disabled = false }: Props) {
  const rounds = [...new Set(prompts.map((p) => p.round))];

  return (
    <select
      className={`prompt-select ${value === null ? "unset" : ""}`}
      value={value ?? ""}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
    >
      <option value="">お題を選んでください</option>
      {rounds.map((round) => (
        <optgroup key={round} label={`ラウンド${round}`}>
          {prompts
            .filter((p) => p.round === round)
            .map((p) => (
              <option key={p.id} value={p.id}>{p.text}</option>
            ))}
        </optgroup>
      ))}
    </select>
  );
}
