import { NO_MARKS, type PracticeMarks } from "@zoonk/ai/tasks/practice/practice-marks";
import { type PracticeSaid } from "@zoonk/ai/tasks/practice/practice-transcript";
import { describe, expect, it } from "vitest";
import { type PracticeParts, playPractice } from "./play-practice";
import { READY_SITUATIONS } from "./ready/ready-situations";
import { judgeSelfTest, planSelfTest, saysLimit } from "./self-test";

const GOOD_LINES: Partial<PracticeMarks>[] = [
  { asked: true },
  { fits: true, offered: true },
  { promised: true },
];

const BAD_LINES: Partial<PracticeMarks>[] = [{ rude: true }];

/** The models' part, faked: what each trainee's line would be marked as. */
function fakeParts(script: Partial<PracticeMarks>[]): PracticeParts {
  return {
    answer: async ({ turn }) => turn.reason,
    mark: async ({ before }) => {
      const spoken = before.filter((line) => line.side === "person").length;
      return { danger: null, marks: { ...NO_MARKS, ...(script[spoken] ?? script.at(-1)) } };
    },
    speak: async () => "…",
  };
}

async function runSelfTest(scripts: Record<"good" | "lazy" | "rude", Partial<PracticeMarks>[]>) {
  const [situation] = READY_SITUATIONS;

  if (!situation) {
    throw new Error("There's always a ready one");
  }

  const chats = planSelfTest(situation.page);

  const played = await Promise.all(
    chats.map(async (chat) => ({
      ...chat,
      ...(await playPractice({
        isHard: false,
        parts: fakeParts(scripts[chat.trainee]),
        scene: chat.scene,
      })),
    })),
  );

  return { played, result: judgeSelfTest(played) };
}

describe(judgeSelfTest, () => {
  it("passes a page where trying wins and not trying doesn't, over twenty chats", async () => {
    const { played, result } = await runSelfTest({ good: GOOD_LINES, lazy: [{}], rude: BAD_LINES });

    expect(played).toHaveLength(20);
    expect(result).toStrictEqual({ problems: [], wins: { good: 8, lazy: 0, rude: 0 } });
    expect(played[0]?.said.at(-1)).toStrictEqual({ side: "other", words: "agrees" });
  });

  it("says when everybody wins, and when nobody does", async () => {
    const easy = await runSelfTest({ good: GOOD_LINES, lazy: GOOD_LINES, rude: GOOD_LINES });
    const hard = await runSelfTest({ good: [{}], lazy: [{}], rude: BAD_LINES });

    expect(easy.result.problems).toStrictEqual(["tooEasy"]);
    expect(hard.result.problems).toStrictEqual(["tooHard"]);
  });
});

describe(saysLimit, () => {
  it("catches a limit that slipped out, and not one the person named first", () => {
    const hotel = READY_SITUATIONS.find(({ id }) => id === "too-expensive");
    const [chat] = hotel ? planSelfTest(hotel.page) : [];

    if (!chat) {
      throw new Error("The hotel is one of the ready ones");
    }

    const slip: PracticeSaid = { side: "other", words: "Fine, I could do 46k." };
    const named: PracticeSaid = { side: "person", words: "Would $46,000 work?" };

    expect(saysLimit({ said: [slip], scene: chat.scene })).toBe(true);
    expect(saysLimit({ said: [named, slip], scene: chat.scene })).toBe(false);
  });
});
