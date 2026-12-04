export const PAGE_SIZES = [10, 20, 30] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

export type SearchParams = Record<string, string | string[] | undefined>;

export type PageState = { page: number; size: PageSize; from: number; to: number };

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

/** Page and page size from the URL (?page=2&size=20). Defaults: page 1, 10 rows. */
export function readPage(params: SearchParams): PageState {
  const rawSize = Number(first(params.size));
  const size = (PAGE_SIZES as readonly number[]).includes(rawSize) ? (rawSize as PageSize) : 10;
  const rawPage = Number.parseInt(first(params.page) ?? "1", 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const from = (page - 1) * size;
  return { page, size, from, to: from + size - 1 };
}

/** Build a query string from the current params with some keys replaced. */
export function withParams(params: SearchParams, changes: Record<string, string | number | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    const value = first(v);
    if (value !== undefined && value !== "") sp.set(k, value);
  }
  for (const [k, v] of Object.entries(changes)) {
    if (v === null || v === "") sp.delete(k);
    else sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "?";
}
