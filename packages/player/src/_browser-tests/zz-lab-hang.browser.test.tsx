import { expect, test } from "vitest";

const FREEZE_MS = 600_000;

test("lab: a page that stops answering", () => {
  const end = Date.now() + FREEZE_MS;
  let spins = 0;

  while (Date.now() < end) {
    spins += 1;
  }

  expect(spins).toBeGreaterThan(0);
});
