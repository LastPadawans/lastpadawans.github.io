/** Lowercase, strip accents, treat "-" as a space so "galactic legend" finds "galactic-legend". */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/-/g, ' ').toLowerCase();
}
