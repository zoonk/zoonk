import { randomUUID } from "node:crypto";
import { countRows, found, listOf, prisma, queryRows, sql } from "@zoonk/db";
import { goalUnderstandingFixture } from "@zoonk/testing/fixtures/goal-understandings";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import {
  LEARNER_LOCK,
  holdLearnerLock,
  waitForBlockedStatement,
} from "../../_test-utils/learner-lock";
import { mockSession } from "../../_test-utils/mock-session";
import {
  completeUnderstandingDraft,
  failUnderstandingDraft,
  recordUnderstandingRun,
} from "./goal-understanding-run";
import { prepareGoalUnderstandingRun } from "./prepare-goal-understanding-run";
import { revisePathOnboardingDraft } from "./revise-onboarding-draft";
import { startGoalUnderstanding } from "./start-goal-understanding";

async function setup() {
  const user = await userFixture();
  const goal = await goalFixture({ userId: user.id });
  const plan = await planFixture({ goalId: goal.id });
  mockSession(user.id);
  return { plan, user };
}

describe("onboarding writes", () => {
  it.each(["reset", "run", "fail", "complete", "revise"] as const)(
    "takes the marker before draft rows for concurrent %s writes",
    async (kind) => {
      const { user } = await setup();

      const draft = await onboardingDraftFixture({
        prompt: randomUUID(),
        status: (
          {
            complete: "understanding",
            fail: "understanding",
            reset: "failed",
            revise: "understood",
            run: "understanding",
          } as const
        )[kind],
        userId: user.id,
      });

      const write = () => {
        switch (kind) {
          case "reset":
            return prepareGoalUnderstandingRun({ draftId: draft.id });
          case "run":
            return recordUnderstandingRun({ draftId: draft.id, runId: "run-race" });
          case "fail":
            return failUnderstandingDraft(draft.id);
          case "complete":
            return completeUnderstandingDraft({
              draft: { ...draft, clarifications: [], sourceIds: listOf(draft.sourceIds) },
              exams: [],
              understanding: { route: "unsafe" },
            });
          case "revise":
            return revisePathOnboardingDraft({
              draftId: draft.id,
              edit: { field: "displayName", goal: 0, value: "Physics" },
            });
          default:
            throw new Error("Unexpected onboarding writer");
        }
      };

      const holder = holdLearnerLock({
        beforeCommit: (tx) =>
          queryRows(
            sql`SELECT id FROM onboarding_drafts WHERE id = ${draft.id}::uuid FOR UPDATE`,
            {},
            tx,
          ),
        userId: user.id,
      });

      const pid = await holder.pid;
      const writes = Promise.all([write(), write()]);

      try {
        await waitForBlockedStatement(pid, LEARNER_LOCK, 2);
      } finally {
        holder.release();
        await Promise.all([holder.done, writes]);
      }

      await expect(writes).resolves.toHaveLength(2);
    },
  );

  it("takes the marker before inserting a cached draft", async () => {
    const { user } = await setup();
    const prompt = randomUUID();
    await goalUnderstandingFixture({ goal: prompt, result: { route: "unsafe" }, userId: user.id });
    const holder = holdLearnerLock({ userId: user.id });
    const pid = await holder.pid;
    const start = startGoalUnderstanding({ goal: prompt, language: "en" });

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK);

      await expect(
        countRows(prisma.orm.public.OnboardingDraft.where({ userId: user.id })),
      ).resolves.toBe(0);
    } finally {
      holder.release();
      await Promise.all([holder.done, start]);
    }
  });

  it("keeps both concurrent card edits when they started with the same draft", async () => {
    const { user } = await setup();
    const draft = await onboardingDraftFixture({ userId: user.id });
    const holder = holdLearnerLock({ userId: user.id });
    const pid = await holder.pid;

    const edits = Promise.all([
      revisePathOnboardingDraft({
        draftId: draft.id,
        edit: { field: "displayName", goal: 0, value: "Physics" },
      }),
      revisePathOnboardingDraft({
        draftId: draft.id,
        edit: { field: "title", goal: 0, value: "Physics at work" },
      }),
    ]);

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK, 2);
    } finally {
      holder.release();
      await Promise.all([holder.done, edits]);
    }

    await expect(edits).resolves.toMatchObject([{ status: "revised" }, { status: "revised" }]);

    await expect(
      prisma.orm.public.OnboardingDraft.where({ id: draft.id }).firstOrThrow(),
    ).resolves.toMatchObject({
      understanding: { goals: [{ draft: { displayName: "Physics", title: "Physics at work" } }] },
    });
  });

  it("keeps a completed draft when a failed reset was waiting for the marker", async () => {
    const { user } = await setup();

    const draft = await onboardingDraftFixture({
      prompt: randomUUID(),
      status: "failed",
      userId: user.id,
    });

    const holder = holdLearnerLock({
      beforeCommit: (tx) =>
        found(
          tx.orm.public.OnboardingDraft.where({ id: draft.id }).updateAll({
            status: "understood",
            understanding: { status: "unsafe" },
          }),
        ),
      userId: user.id,
    });

    const pid = await holder.pid;
    const reset = prepareGoalUnderstandingRun({ draftId: draft.id });

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK);
    } finally {
      holder.release();
      await Promise.all([holder.done, reset]);
    }

    await expect(reset).resolves.toMatchObject({
      draft: { status: "understood" },
      status: "understood",
    });
  });
});
