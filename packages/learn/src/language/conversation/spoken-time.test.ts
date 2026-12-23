import { describe, expect, it } from "vitest";
import { NO_SPOKEN_TIME, countHeardWords, hearSample } from "./spoken-time";

function hear(time: typeof NO_SPOKEN_TIME, from: number, to: number) {
  const voiced = hearSample(hearSample(time, { at: from, speaking: true, voiced: true }), {
    at: to,
    speaking: true,
    voiced: true,
  });

  return hearSample(voiced, { at: to + 1000, speaking: false, voiced: false });
}

describe(countHeardWords, () => {
  it("counts each stretch of the learner's speech once its words come back", () => {
    const first = countHeardWords(hear(NO_SPOKEN_TIME, 1000, 3000));
    const second = countHeardWords(hear(first, 8000, 9500));

    expect([first.spokenMs, second.spokenMs]).toStrictEqual([2000, 3500]);
  });

  it("counts nothing for a room that only made noise", () => {
    expect(hear(NO_SPOKEN_TIME, 1000, 60_000).spokenMs).toBe(0);
  });

  it("drops a noise no words came back for, so the learner's next words don't count it", () => {
    const noise = hear(NO_SPOKEN_TIME, 1000, 30_000);

    expect(countHeardWords(hear(noise, 36_000, 38_000)).spokenMs).toBe(2000);
  });
});
