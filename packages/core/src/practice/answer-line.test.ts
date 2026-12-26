import { randomUUID } from "node:crypto";
import { markPracticeLine } from "@zoonk/ai/tasks/practice/mark-practice-line";
import { NO_MARKS } from "@zoonk/ai/tasks/practice/practice-marks";
import { streamPracticeLine } from "@zoonk/ai/tasks/practice/write-practice-line";
import { eq, foundRow, tables } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setAiPrice } from "../_test-utils/company-learner";
import { get } from "../teams/_test-utils/ask-teams";
import { startPaying } from "../teams/_test-utils/paying-team";
import { type TeamsWorld, makeTeamsWorld } from "../teams/_test-utils/teams-world";
import { answerLine } from "./answer-line";
import { hearLine } from "./hear-line";
import { startPractice } from "./start-practice";

vi.mock("@zoonk/ai/tasks/practice/mark-practice-line", () => ({ markPracticeLine: vi.fn() }));

vi.mock("@zoonk/ai/tasks/practice/write-practice-line", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  streamPracticeLine: vi.fn(),
}));

function modelSays(text: Promise<string>) {
  // Whoever asks for the words waits for them too, and a promise nobody reads yet isn't a crash.
  text.catch(() => null);

  vi.mocked(streamPracticeLine).mockReturnValueOnce({
    generation: { text, textStream: new ReadableStream() },
  } as unknown as ReturnType<typeof streamPracticeLine>);
}

async function keep(answered: Awaited<ReturnType<typeof answerLine>>) {
  if (answered.status !== "ready" || answered.data.kind !== "stream") {
    throw new Error(`Nothing streamed: ${JSON.stringify(answered)}`);
  }

  return answered.data.saved;
}

describe("the other person's answer", () => {
  let world: TeamsWorld;

  // copied-on-purpose: each file mocks its own models, and its people practice in a company of their own.
  beforeAll(async () => {
    world = await makeTeamsWorld();
    await startPaying(world);
  });

  beforeEach(() => {
    setAiPrice();
    vi.clearAllMocks();

    vi.mocked(markPracticeLine).mockResolvedValue({
      data: { danger: null, marks: { ...NO_MARKS, asked: true } },
    } as Awaited<ReturnType<typeof markPracticeLine>>);
  });

  async function sayLine() {
    const company = world.address;
    const requestId = randomUUID();

    const { runId } = await get(world, {
      as: "nina",
      capability: startPractice,
      sent: {
        channel: "chat",
        isHard: false,
        situationId: world.practice.situationId,
        workId: null,
      },
    });

    await world.as("nina", () => hearLine({ company, requestId, runId, text: "When?" }));
    const answer = () => world.as("nina", () => answerLine({ company, requestId, runId }));

    return { answer, runId };
  }

  it("is written once for the same line sent again while it comes, and everybody gets it", async () => {
    const { answer } = await sayLine();
    const model = Promise.withResolvers<string>();
    modelSays(model.promise);

    const asked = [answer(), answer(), answer()];
    const streamed = await Promise.race(asked);

    model.resolve("By Saturday.");
    const kept = await keep(streamed);
    const all = await Promise.all(asked);
    const later = await answer();

    const saved = { data: { kind: "saved", words: "By Saturday." }, status: "ready" };

    expect(kept).toBe("By Saturday.");
    expect(all.filter((answered) => answered !== streamed)).toStrictEqual([saved, saved]);
    expect(later).toStrictEqual(saved);
    expect(streamPracticeLine).toHaveBeenCalledOnce();
  });

  it("goes to whoever waits for it when the first try fails", async () => {
    const { answer } = await sayLine();
    const model = Promise.withResolvers<string>();
    modelSays(model.promise);

    const asked = [answer(), answer()];
    const first = await Promise.race(asked);
    modelSays(Promise.resolve("By Saturday."));
    model.reject(new Error("The stream broke"));

    await expect(keep(first)).rejects.toThrow("The stream broke");

    const all = await Promise.all(asked);
    const second = all.find((answered) => answered !== first);

    await expect(second && keep(second)).resolves.toBe("By Saturday.");
    expect(streamPracticeLine).toHaveBeenCalledTimes(2);
  });

  it("can be asked for again at once when the model fails in the middle", async () => {
    const { answer } = await sayLine();
    modelSays(Promise.reject(new Error("The stream broke")));
    const broken = await answer();

    await expect(keep(broken)).rejects.toThrow("The stream broke");

    modelSays(Promise.resolve("By Saturday."));

    await expect(answer().then((again) => keep(again))).resolves.toBe("By Saturday.");
  });

  it("is written again once whoever was having it written is long gone", async () => {
    const { answer, runId } = await sayLine();
    modelSays(Promise.withResolvers<string>().promise);
    await answer();

    const run = foundRow(await world.db.query.practiceRuns.findFirst({ where: { id: runId } }));
    const { answering } = run.result as { answering: { at: number; requestId: string } };

    await world.db
      .update(tables.practiceRuns)
      .set({ result: { answering: { ...answering, at: answering.at - 21 * MS_PER_SECOND } } })
      .where(eq(tables.practiceRuns.id, runId));

    modelSays(Promise.resolve("By Saturday."));

    await expect(answer().then((again) => keep(again))).resolves.toBe("By Saturday.");
    expect(streamPracticeLine).toHaveBeenCalledTimes(2);
  });
});
