/** What staff pasted, however it was separated, each address once. */
export function readWebsites(text: string): string[] {
  return [...new Set(text.split(/[\s,;]+/u).filter(Boolean))];
}
