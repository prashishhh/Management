/** Page numbers to show: first, last, current and neighbours, with gaps as null. */
export function pageList(current, total) {
  const wanted = new Set([1, total, current - 1, current, current + 1]);
  const pages = [...wanted].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  return pages.flatMap((n, i) => (i && n - pages[i - 1] > 1 ? [null, n] : [n]));
}
