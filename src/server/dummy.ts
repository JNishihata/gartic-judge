import sharp from "sharp";

const WIDTH = 770;
const HEIGHT = 525;

const PROMPT_CHAINS: string[][] = [
  ["哲学的なプリン、おみ足付き", "考えごとをする足の生えたプリン", "歩くプリン", "散歩中のゼリー", "ゼリーの遠足"],
  ["屋上でラジオ体操するペンギン", "運動するペンギン", "踊る鳥", "フラミンゴのダンス教室", "バレエ教室"],
  ["ねこの宅配便", "荷物を運ぶ猫", "猫の引っ越し", "段ボールに入る猫", "箱入り猫"],
  ["月でパンを焼く宇宙人", "丸いものを焼く人", "UFOを作る工場", "宇宙船の修理", "ロケットの整備士"],
  ["木に登って降りられない犬", "木の上の犬", "鳥の巣を守る犬", "犬の警備員", "ガードマンのイヌ"],
  ["いちごの侍", "剣を持ったいちご", "フルーツの合戦", "果物の運動会", "八百屋の大セール"],
  ["箱の中にまた箱", "入れ子の箱", "マトリョーシカ", "人形の家族", "おばあちゃんの人形"],
];

const NICKNAMES = ["ゆき", "たろ", "みみ", "ぽん", "きら", "そら", "りん", "はる"];
const COLORS = ["#e53935", "#1e88e5", "#43a047", "#fb8c00", "#8e24aa", "#00897b", "#6d4c41", "#f4511e"];

const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function makeDummyAlbumGif(seed: number, players = 6 + (seed % 3)): Promise<Buffer> {
  const chain = PROMPT_CHAINS[seed % PROMPT_CHAINS.length];
  const svgs: string[] = [];

  for (let step = 0; step < players; step++) {
    const player = { nickname: NICKNAMES[(seed + step) % NICKNAMES.length], color: COLORS[(seed + step) % COLORS.length] };
    const isText = step % 2 === 0;
    const body = isText
      ? textBubble(chain[Math.min(step / 2, chain.length - 1)])
      : doodle(seed * 31 + step * 7 + 1);
    svgs.push(sceneFrame(body, step, players, player));
  }

  const pngs = await Promise.all(svgs.map((svg) => sharp(Buffer.from(svg)).png().toBuffer()));
  return sharp(pngs, { join: { animated: true } })
    .gif({ delay: pngs.map(() => 2500), loop: 0 })
    .toBuffer();
}

function sceneFrame(body: string, step: number, total: number, player: { nickname: string; color: string }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
  <rect width="100%" height="100%" fill="#7b1fc4"/>
  <text x="40" y="70" font-size="34" font-weight="bold" fill="#fff" font-family="sans-serif">TEST PHONE</text>
  <text x="${WIDTH - 30}" y="40" font-size="18" fill="#fff" text-anchor="end" font-family="sans-serif">DUMMY ALBUM</text>
  ${body}
  <circle cx="${WIDTH - 90}" cy="${HEIGHT - 90}" r="48" fill="${player.color}" stroke="#fff" stroke-width="5"/>
  <text x="${WIDTH - 160}" y="${HEIGHT - 40}" font-size="22" fill="#fff" text-anchor="end" font-family="sans-serif">${escapeXml(player.nickname)}</text>
  ${progressBar(step, total)}
</svg>`;
}

function progressBar(step: number, total: number) {
  const gap = 6;
  const width = (WIDTH - 20 - gap * (total - 1)) / total;
  return Array.from({ length: total }, (_, i) => {
    const x = 10 + i * (width + gap);
    const fill = i === step ? "#e9dcff" : "#9c6ad6";
    return `<rect x="${x}" y="${HEIGHT - 16}" width="${width}" height="8" rx="2" fill="${fill}"/>`;
  }).join("");
}

function textBubble(text: string) {
  const fontSize = text.length > 14 ? 30 : 36;
  return `<rect x="95" y="145" width="580" height="250" rx="30" fill="#fff" stroke="#2b0a4d" stroke-width="3"/>
  <text x="385" y="280" font-size="${fontSize}" text-anchor="middle" font-family="sans-serif" fill="#2b0a4d">${escapeXml(text)}</text>`;
}

function doodle(seed: number) {
  let state = seed;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;

  const shapes: string[] = [];
  const count = 6 + Math.floor(random() * 6);
  for (let i = 0; i < count; i++) {
    const color = COLORS[Math.floor(random() * COLORS.length)];
    const x = 140 + random() * 480;
    const y = 140 + random() * 260;
    switch (Math.floor(random() * 3)) {
      case 0:
        shapes.push(`<circle cx="${x}" cy="${y}" r="${15 + random() * 45}" fill="${color}" opacity="0.85"/>`);
        break;
      case 1:
        shapes.push(`<rect x="${x - 30}" y="${y - 30}" width="${30 + random() * 70}" height="${30 + random() * 60}" rx="8" fill="${color}" opacity="0.85"/>`);
        break;
      default:
        shapes.push(`<path d="M${x} ${y} q ${random() * 120 - 60} ${random() * 120 - 60} ${random() * 160 - 80} ${random() * 80 - 40}" stroke="${color}" stroke-width="8" fill="none" stroke-linecap="round"/>`);
    }
  }
  return `<rect x="95" y="110" width="580" height="320" rx="12" fill="#fff" stroke="#2b0a4d" stroke-width="3"/>${shapes.join("")}`;
}
