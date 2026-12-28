function headerValue(notation: string, field: string): string | null {
  const match = new RegExp(`^${field}:(.*)$`, "mu").exec(notation);
  const value = match?.[1]?.trim();
  return value || null;
}

export function notationHeader(notation: string): {
  composer: string | null;
  title: string | null;
} {
  return { composer: headerValue(notation, "C"), title: headerValue(notation, "T") };
}

export function notationToDraw(notation: string): string {
  const body = notation
    .split("\n")
    .filter((line) => !/^[TC]:/u.test(line))
    .join("\n");

  return /^X:/mu.test(body) ? body : `X:1\n${body}`;
}
