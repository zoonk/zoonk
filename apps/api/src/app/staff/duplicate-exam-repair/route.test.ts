import { STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { db } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { signInStaff, staffRequest } from "../_test-utils/requests";
import { POST as postRepair } from "./route";

const REPAIR_SCOPES = [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE];

function repair(body: { apply?: boolean; copyId: string; keptId: string }) {
  return postRepair(staffRequest({ body, path: "/staff/duplicate-exam-repair" }));
}

describe("duplicate exam repair", () => {
  it("says what would move for a read login, and merges only with repair access", async () => {
    const [copy, kept, learner] = await Promise.all([
      examBlueprintFixture({ role: "Clerk" }),
      examBlueprintFixture({ role: "Clerk" }),
      userFixture(),
    ]);

    await examBlueprintFixture({ examId: copy.examId, role: "Auditor" });

    const goal = await goalFixture({ examBlueprintId: copy.id, kind: "exam", userId: learner.id });

    const ids = { copyId: copy.examId, keptId: kept.examId };
    const readGoal = () => db.query.goals.findFirst({ where: { id: goal.id } });
    await signInStaff({ scopes: [STAFF_READ_SCOPE] });

    const preview = await repair(ids);

    await expect(preview.json()).resolves.toMatchObject({
      copy: { jobs: ["Clerk", "Auditor"] },
      kept: { jobs: ["Clerk"] },
      learners: 1,
      sharedJobs: ["Clerk"],
      status: "preview",
    });

    const refused = await repair({ ...ids, apply: true });

    expect(refused.status).toBe(403);
    await expect(readGoal()).resolves.toMatchObject({ examBlueprintId: copy.id });

    await signInStaff({ scopes: REPAIR_SCOPES });
    const applied = await repair({ ...ids, apply: true });

    await expect(applied.json()).resolves.toMatchObject({ learners: 1, status: "merged" });

    await expect(readGoal()).resolves.toMatchObject({
      examBlueprintId: kept.id,
      examId: kept.examId,
    });
  });

  it("never merges a learner's own exam", async () => {
    const owner = await userFixture();

    const [own, shared] = await Promise.all([
      examBlueprintFixture({ ownerId: owner.id, visibility: "private" }),
      examBlueprintFixture(),
    ]);

    await signInStaff({ scopes: REPAIR_SCOPES });
    const refused = await repair({ apply: true, copyId: own.examId, keptId: shared.examId });

    expect(refused.status).toBe(404);
  });
});
