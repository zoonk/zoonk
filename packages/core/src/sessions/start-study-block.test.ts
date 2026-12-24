import { prisma } from "@zoonk/db";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { startStudyBlock } from "./start-study-block";

async function setup() {
  freezeClock();
  const user = await userFixture();
  await learningProfileFixture({ userId: user.id });
  const session = await studySessionFixture({ userId: user.id });

  const blocks = await Promise.all([
    studySessionBlockFixture({ position: 0, sessionId: session.id, status: "active" }),
    studySessionBlockFixture({ position: 1, sessionId: session.id, status: "skipped" }),
  ]);

  mockSession(user.id);
  return { blocks, session, user };
}

describe(startStudyBlock, () => {
  it("resumes a started block and passes over a skipped block from the same record", async () => {
    const {
      blocks: [active, skipped],
      session,
    } = await setup();

    await expect(
      startStudyBlock({ blockId: skipped.id, input: { timeZone: "UTC" }, sessionId: session.id }),
    ).resolves.toStrictEqual({ status: "blockFinished" });

    await expect(
      startStudyBlock({ blockId: active.id, input: { timeZone: "UTC" }, sessionId: session.id }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(
      prisma.orm.public.StudySessionBlock.where({ id: active.id }).first(),
    ).resolves.toMatchObject({ sessionId: session.id, status: "active" });
  });
});
