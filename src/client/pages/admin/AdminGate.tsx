import { useCallback, useEffect, useState } from "react";
import { api } from "../../api.ts";
import type { AuthMode } from "../../../shared/types.ts";
import { AdminPage } from "./AdminPage.tsx";
import { PrintPage } from "./PrintPage.tsx";
import { PresentPage } from "../present/PresentPage.tsx";

interface Session {
  authMode: AuthMode;
  loggedIn: boolean;
  needsSetup: boolean;
}

export function AdminGate({ page }: { page: "admin" | "present" | "print" }) {
  const [session, setSession] = useState<Session | null>(null);
  const [unreachable, setUnreachable] = useState(false);

  const loadSession = useCallback(() => {
    api<Session>("/api/admin/session")
      .then(setSession)
      .catch(() => setUnreachable(true));
  }, []);

  useEffect(loadSession, [loadSession]);

  if (unreachable) {
    return (
      <div className="center-msg">
        ログイン状態を確認できませんでした。ログインが必要です。
        <br />
        <button className="btn primary" onClick={() => location.reload()}>ページを再読み込み</button>
      </div>
    );
  }
  if (!session) return <div className="center-msg">読み込み中…</div>;
  if (session.needsSetup) {
    return <div className="center-msg">認証が設定されていません。README の「認証の設定」を見て環境変数を設定してください。</div>;
  }
  if (!session.loggedIn) {
    if (session.authMode === "cloudflare-access") {
      return <div className="center-msg">Cloudflare Access の認証を確認できませんでした。ページを再読み込みして、もう一度ログインしてください。</div>;
    }
    return <LoginForm onLoggedIn={loadSession} />;
  }

  if (page === "present") return <PresentPage />;
  if (page === "print") return <PrintPage />;
  return <AdminPage authMode={session.authMode} />;
}

function LoginForm({ onLoggedIn }: { onLoggedIn: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api("/api/admin/login", { method: "POST", json: { password } });
      onLoggedIn();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <form className="login" onSubmit={submit}>
      <h1>管理者ログイン</h1>
      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="管理者パスワード" autoFocus />
      <button className="btn primary">ログイン</button>
      {error && <div className="err">{error}</div>}
    </form>
  );
}
