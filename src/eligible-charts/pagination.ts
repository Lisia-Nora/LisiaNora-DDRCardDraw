export const ELIGIBLE_CHARTS_PAGE_SIZE = 100;

export function getPagination(
  totalItems: number,
  requestedPage: number,
  pageSize = ELIGIBLE_CHARTS_PAGE_SIZE,
) {
  const pageCount = Math.max(1, Math.ceil(totalItems / pageSize));
  const page = Math.min(Math.max(0, requestedPage), pageCount - 1);
  const start = page * pageSize;
  const end = Math.min(start + pageSize, totalItems);

  return { page, pageCount, start, end };
}
