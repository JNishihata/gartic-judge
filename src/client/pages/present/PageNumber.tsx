import type { Page } from "./slides.ts";

export function PageNumber({ page }: { page: Page }) {
  if (page.total === 1) return null;
  return <span className="p-page">{page.number}/{page.total}</span>;
}
