export const SCORING_NOTES = [
  "絵の場面に文字（ひらがな・カタカナ・漢字・英語・数字）を書くのは反則です。AIの採点で減点されます。矢印や記号を使ってよいかはAIが判断します。",
  "AIは身内の人の名前や内輪ネタを知りません。お題に入れてもかまいませんが、そのお題の伝わり度や難しさは正しく判定できないことがあります。",
  "AIの採点は目安です。同じアルバムでも採点し直すと数点変わることがあります。",
  "最初のお題の難しさもAIが判定します。難しいお題ほど、伝わり度は甘めに採点されます。",
];

export function ScoringNotes() {
  return (
    <ul className="notes">
      {SCORING_NOTES.map((note) => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  );
}
