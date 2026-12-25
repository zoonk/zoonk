const SERBIAN_LETTERS = "абвгдђежзијклљмнњопрстћуфхцчџш";

export function randomSerbianKey(): string {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(12)),
    (byte) => SERBIAN_LETTERS[byte % SERBIAN_LETTERS.length],
  ).join("");
}
