import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { showInOrder } from "./_utils/shown-order";
import { answerStudyQuestion } from "./answer-study-question";
import { toBlockPayload } from "./block-payload";
import { finishStudyBlock } from "./finish-study-block";
import { getStudyBlock } from "./get-study-block";

describe("a checkpoint's saved option order", () => {
  it.each(["stored", "shuffled", "sorted", "fixed", "quoted"])(
    "shows, grades and reviews %s prices in the same order",
    async (order) => {
      const [user, skill] = await Promise.all([userFixture(), skillFixture()]);
      const original = choiceItemContent();
      const prices = ["About $40,000", "About $30,000", "About $80,000", "About $60,000"];

      const content = {
        ...original,
        fixedOrder: order === "fixed",
        options: original.options.map((option, index) => ({ ...option, text: prices[index] })),
        ...(order === "quoted" && { quoted: true }),
      };

      const item = await itemFixture({ content, skillId: skill.id });
      const shuffled = (id: string) => showInOrder({ items: prices, seed: `${id}:${item.id}` });

      const blockId = Array.from({ length: 50 }, () => crypto.randomUUID()).find(
        (id) => shuffled(id).indexOf("About $40,000") > 1,
      );

      if (!blockId) {
        throw new Error("Expected a shuffle distinct from both other orders");
      }

      const sorted = ["About $30,000", "About $40,000", "About $60,000", "About $80,000"];
      const expected = order === "sorted" ? sorted : prices;
      const displayed = order === "shuffled" ? shuffled(blockId) : expected;
      const session = await studySessionFixture({ startedAt: new Date(), userId: user.id });

      const block = await studySessionBlockFixture({
        id: blockId,
        kind: "checkpoint",
        payload: toBlockPayload({
          checkpoint: {
            kind: "boss",
            mock: false,
            passMark: 1,
            phase: 0,
            rematch: false,
            timeLimitMinutes: null,
          },
          itemIds: [item.id],
          shufflesOptions: order === "stored" ? undefined : true,
          sortsOptions: order === "shuffled" ? undefined : true,
        }),
        sessionId: session.id,
        startedAt: new Date(),
        status: "active",
      });

      mockSession(user.id);

      const detail = await getStudyBlock({ blockId: block.id, sessionId: session.id });
      const shown = detail.status === "ready" ? detail.detail.questions[0]?.options : null;

      expect(shown).toStrictEqual(displayed);

      const right = { selectedIndex: displayed.indexOf("About $40,000") };

      await expect(
        answerStudyQuestion({
          blockId: block.id,
          input: { answer: right, durationMs: 1000, itemId: item.id },
          sessionId: session.id,
        }),
      ).resolves.toMatchObject({ feedback: { isCorrect: true }, status: "ready" });

      await expect(
        finishStudyBlock({ blockId: block.id, input: { timeZone: "UTC" }, sessionId: session.id }),
      ).resolves.toMatchObject({
        completion: { checkpoint: { answers: [{ correctAnswer: right, isCorrect: true }] } },
        status: "ready",
      });
    },
  );
});
