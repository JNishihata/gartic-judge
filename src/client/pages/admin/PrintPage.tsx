import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { api } from "../../api.ts";
import type { AdminState } from "../../../shared/types.ts";
import { uploadUrl } from "./PrepTab.tsx";

interface PrintItem {
  letter: string;
  url: string;
  qrDataUrl: string;
}

export function PrintPage() {
  const [items, setItems] = useState<PrintItem[] | null>(null);

  useEffect(() => {
    api<AdminState>("/api/admin/state").then(async (state) => {
      const list = await Promise.all(
        state.teams.map(async (team) => {
          const url = uploadUrl(team.token);
          const qrDataUrl = await QRCode.toDataURL(url, { margin: 1, width: 600, errorCorrectionLevel: "M" });
          return { letter: team.letter, url, qrDataUrl };
        }),
      );
      setItems(list);
    });
  }, []);

  if (!items) return <div className="center-msg">読み込み中…</div>;

  return (
    <div className="print">
      <div className="no-print row">
        <button className="btn primary" onClick={() => window.print()}>印刷する</button>
        <span className="muted">1チーム1枚ずつ印刷されます。</span>
      </div>
      {items.map((item) => (
        <div className="print-page" key={item.letter}>
          <div className="print-team">チーム {item.letter}</div>
          <img src={item.qrDataUrl} alt="" />
          <ol className="print-steps">
            <li>ガーティックフォンの結果画面で、アルバムをGIFで保存する</li>
            <li>このQRコードをスマホで読み取る</li>
            <li>「GIFを選ぶ」から全員分のアルバムを選んで送る</li>
          </ol>
          <div className="print-url">{item.url}</div>
          <div className="print-note">このQRコードはチーム{item.letter}専用です。ほかのチームに見せないでください。</div>
        </div>
      ))}
    </div>
  );
}
