/** Indented as far as the list it's in, which a page's Markdown can nest deep. */
const OPENING = /^(?<indent>\s*)(?<fence>`{3,}(?=[^`]*$)|~{3,})(?<info>.*)$/u;

export function readFenceStart(
  line: string,
): { fence: string; indent: string; info: string } | null {
  const { fence, indent = "", info = "" } = OPENING.exec(line)?.groups ?? {};
  return fence ? { fence, indent, info } : null;
}

export function isFenceEnd(line: string, fence: string): boolean {
  const text = line.trim();
  return text.length >= fence.length && text === fence.charAt(0).repeat(text.length);
}
