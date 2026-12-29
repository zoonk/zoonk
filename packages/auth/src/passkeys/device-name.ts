const DEVICES = [
  ["iPhone", /iPhone/u],
  ["iPad", /iPad/u],
  ["Android", /Android/u],
  ["Chromebook", /CrOS/u],
  ["Mac", /Macintosh/u],
  ["Windows", /Windows/u],
  ["Linux", /Linux/u],
] as const;

/** What people call the device this page is open on, by its brand, which reads the same in every language. */
export function getDeviceName(): string | null {
  const { maxTouchPoints, userAgent } = globalThis.navigator;
  const name = DEVICES.find(([, pattern]) => pattern.test(userAgent))?.[0] ?? null;

  // An iPad asks for desktop pages as a Mac does, and no Mac has a touch screen.
  return name === "Mac" && maxTouchPoints > 1 ? "iPad" : name;
}
