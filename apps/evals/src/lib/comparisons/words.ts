export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function humanizeKey(key: string): string {
  const words = key
    .replaceAll(/(?<before>[a-z0-9])(?<after>[A-Z])/gu, "$<before> $<after>")
    .replaceAll(/[_-]+/gu, " ")
    .toLowerCase()
    .trim();

  return words.charAt(0).toUpperCase() + words.slice(1);
}
