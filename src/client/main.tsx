import { createRoot } from "react-dom/client";
import "./styles.css";
import { AdminGate } from "./pages/admin/AdminGate.tsx";
import { UploadPage } from "./pages/upload/UploadPage.tsx";

function Root() {
  const path = location.pathname;

  const upload = path.match(/^\/u\/([A-Za-z0-9_-]+)\/?$/);
  if (upload) return <UploadPage token={upload[1]} />;

  if (path.startsWith("/present")) return <AdminGate page="present" />;
  if (path.startsWith("/admin/print")) return <AdminGate page="print" />;
  if (path.startsWith("/admin") || path === "/") return <AdminGate page="admin" />;

  return <div className="center-msg">ページが見つかりません</div>;
}

createRoot(document.getElementById("root")!).render(<Root />);
