import { describe, expect, it } from "vitest";
import { pickNextScene } from "./next-scene";
import { READY_SITUATIONS } from "./ready/ready-situations";

describe(pickNextScene, () => {
  it.each(READY_SITUATIONS.map((situation) => [situation.id, situation] as const))(
    "is somebody new the second time, with nothing left of the first: %s",
    (_id, { language, page }) => {
      const first = pickNextScene({ language, page, timesBefore: 0 });
      const second = pickNextScene({ language, page, timesBefore: 1 });
      const third = pickNextScene({ language, page, timesBefore: 2 });

      expect(first.person.name).toBe(page.person.name);
      expect(new Set([first, second, third].map(({ person }) => person.name)).size).toBe(3);
      expect(second.hides).not.toBe(first.hides);

      const firstName = new RegExp(String.raw`\b${page.person.name.split(" ")[0]}\b`, "u");

      expect(JSON.stringify([second, third])).not.toMatch(firstName);
    },
  );
});
