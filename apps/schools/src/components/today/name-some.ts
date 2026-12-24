const MOST_NAMED = 3;

export function nameSome(names: readonly string[]): string {
  const more = names.length - MOST_NAMED;
  return [names.slice(0, MOST_NAMED).join(", "), more > 0 && `+${more}`].filter(Boolean).join(" ");
}
