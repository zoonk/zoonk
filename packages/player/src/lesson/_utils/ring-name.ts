const BOLD = /\*\*(?<name>[^*]+)\*\*/u;

/** What the screen's words call the ringed control: they set its name in bold. */
export function getRingName(text: string): string | null {
  return BOLD.exec(text)?.groups?.name ?? null;
}
