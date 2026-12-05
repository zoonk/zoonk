import { randomUUID } from "node:crypto";
import { studyBlockSkipResultSchema } from "@zoonk/core/sessions/set-study-block-skipped-contract";
import { expect, test } from "@zoonk/e2e/fixtures";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { studySessionResponseSchema } from "../src/lib/openapi/schemas/study-sessions";
import { createBearerLearner } from "./helpers/bearer";
import { readBody } from "./helpers/response";

test("skip and put back are bound to the bearer, goal, date and shown block revision", async ({
  baseURL,
}) => {
  if (!baseURL) {
    throw new Error("Expected the running API URL");
  }

  const [learner, stranger] = await Promise.all([
    createBearerLearner({ baseURL, prefix: "study-skips" }),
    createBearerLearner({ baseURL, prefix: "study-skips-stranger" }),
  ]);

  try {
    const [goal, anotherGoal] = await Promise.all([
      goalFixture({ timezone: "UTC", userId: learner.userId }),
      goalFixture({ timezone: "UTC", userId: learner.userId }),
    ]);

    const session = await studySessionFixture({ goalId: goal.id, userId: learner.userId });

    const block = await studySessionBlockFixture({
      estimatedMinutes: 5,
      kind: "practice",
      sessionId: session.id,
    });

    const path = `/v1/goals/${goal.id}/study-sessions/block-skips`;
    const shownDate = session.localDate.toISOString().slice(0, 10);

    const data = {
      shownDate,
      skipped: true,
      target: { blockId: block.id, kind: "block" },
      timeZone: "UTC",
    };

    const submit = async (body: object) =>
      readBody({
        response: await learner.api.post(path, { data: body }),
        schema: studyBlockSkipResultSchema,
      });

    const [foreign, wrongGoal, badRevision] = await Promise.all([
      stranger.api.post(path, { data }),
      learner.api.post(`/v1/goals/${anotherGoal.id}/study-sessions/block-skips`, { data }),
      learner.api.post(path, { data: { ...data, skipRevision: 1 } }),
    ]);

    expect(foreign.status()).toBe(404);
    expect(wrongGoal.status()).toBe(404);
    expect(badRevision.status()).toBe(400);

    const stale = {
      ...data,
      target: {
        kind: "ref",
        ref: {
          areaId: null,
          chapterId: null,
          checkpoint: null,
          flags: {
            extra: false,
            fullReview: false,
            mistakesOnly: false,
            refresh: false,
            reinforcement: false,
            weakest: false,
          },
          kind: "practice",
          lessonId: randomUUID(),
          planItemKey: null,
          position: 0,
        },
      },
    };

    expect(await submit(stale)).toEqual({ status: "changed" });

    const yesterday = new Date(session.localDate.getTime() - MS_PER_DAY).toISOString().slice(0, 10);

    expect(await submit({ ...stale, shownDate: yesterday })).toEqual({ status: "changed" });

    expect(await submit(data)).toEqual({ sessionId: session.id, status: "applied" });
    expect(await submit({ ...data, skipRevision: null })).toEqual({ status: "unchanged" });

    const view = await readBody({
      response: await learner.api.get(`/v1/study-sessions/${session.id}`),
      schema: studySessionResponseSchema,
    });

    const skipped = view.blocks.find(({ id }) => id === block.id);

    expect(skipped).toMatchObject({ skip: "putBack", status: "skipped" });

    expect(await submit({ ...data, skipRevision: skipped?.skipRevision, skipped: false })).toEqual({
      sessionId: session.id,
      status: "applied",
    });

    expect(await submit(data)).toEqual({ status: "changed" });
  } finally {
    await Promise.all([learner.api.dispose(), stranger.api.dispose()]);
  }
});
