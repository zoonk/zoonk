import { describe, expect, it } from "vitest";
import { inWaves } from "./waves";

describe(inWaves, () => {
  it("runs a wave together, starts the next when it ends and keeps the items' order", async () => {
    const started: number[] = [];
    const gates = [0, 1, 2].map(() => Promise.withResolvers<null>());

    const running = inWaves([0, 1, 2], 2, async (index) => {
      started.push(index);
      await gates[index]?.promise;
      return index * 10;
    });

    await Promise.resolve();

    expect(started).toStrictEqual([0, 1]);

    gates[1]?.resolve(null);
    await Promise.resolve();

    expect(started).toStrictEqual([0, 1]);

    gates[0]?.resolve(null);
    gates[2]?.resolve(null);

    await expect(running).resolves.toStrictEqual([0, 10, 20]);
    expect(started).toStrictEqual([0, 1, 2]);
  });

  it("starts no later wave after a failure", async () => {
    const started: number[] = [];

    const running = inWaves([0, 1, 2], 2, async (index) => {
      started.push(index);

      if (index === 1) {
        throw new Error("This item failed");
      }

      return index;
    });

    await expect(running).rejects.toThrow("This item failed");
    expect(started).toStrictEqual([0, 1]);
  });
});
