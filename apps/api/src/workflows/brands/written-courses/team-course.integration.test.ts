import { setTimeout } from "node:timers/promises";
import { writeTeamPath } from "@zoonk/ai/tasks/brands/write-team-path";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { createTeamCourse } from "@zoonk/core/brands/courses/create-team-course";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import {
  getBillPeriod,
  payingCompany,
} from "../../../../../../packages/core/src/_test-utils/company-learner";
import { followUpsWorkflow } from "../../follow-ups/follow-ups-workflow";

vi.mock("@zoonk/ai/tasks/brands/write-team-path", () => ({ writeTeamPath: vi.fn() }));

vi.mock("@zoonk/ai/tasks/identity/library-identity-decision", () => ({
  decideLibraryIdentity: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/identity/library-search-terms", () => ({ generateSearchTerms: vi.fn() }));

/** The course looks again this often while its document is read. */
const READING_POLL_MS = 5000;

async function writtenPath() {
  return taskResult({
    description: "Send reminders that work.",
    lessons: ["Pick a due date", "Write a reminder", "Send it on time", "See who paid"].map(
      (title) => ({
        canDo: title,
        description: `${title}.`,
        estimatedMinutes: 3,
        skills: [`${title} ${crypto.randomUUID()}`],
        title,
      }),
    ),
    objectives: ["Get paid"],
    skillKeys: [],
    title: "Paid on time",
    tools: [],
  });
}

describe("a course for a company's team", () => {
  beforeEach(() => {
    vi.mocked(writeTeamPath).mockReset().mockImplementation(writtenPath);
    vi.mocked(decideLibraryIdentity).mockReset().mockResolvedValue({ match: null, verdicts: [] });

    vi.mocked(generateSearchTerms)
      .mockReset()
      .mockImplementation(async ({ subjects }) =>
        taskResult({ subjects: subjects.map(() => ({ terms: [] })) }),
      );
  });

  it("gets its lessons once its document is read, and gives back what the company set aside", async () => {
    const { organization, owner } = await payingCompany();
    const organizationId = organization.id;

    const courseId = await createTeamCourse({
      language: "en",
      organizationId,
      title: "Lend a bike",
      userId: owner.id,
    });

    const document = foundRow(
      await db
        .insert(tables.brandDocuments)
        .values({ audience: "team", organizationId, origin: "upload", title: "Playbook.pdf" })
        .returning(),
    );

    await start(followUpsWorkflow, [{ userId: owner.id }]);
    await setTimeout(READING_POLL_MS);

    expect(writeTeamPath).not.toHaveBeenCalled();

    await db
      .update(tables.brandDocuments)
      .set({ readAt: new Date(), state: "ready" })
      .where(eq(tables.brandDocuments.id, document.id));

    await vi.waitFor(
      async () => {
        await expect(
          db.query.courses.findFirst({
            columns: { outlineStatus: true, visibility: true },
            where: { id: courseId },
          }),
        ).resolves.toStrictEqual({ outlineStatus: "completed", visibility: "private" });
      },
      { interval: 250, timeout: 20_000 },
    );

    await expect(
      db.$count(
        tables.lessons,
        matching.lessons({
          homeChapter: { homeCourseId: courseId },
          organizationId,
          visibility: "private",
        }),
      ),
    ).resolves.toBe(4);

    await vi.waitFor(
      async () => {
        await expect(getBillPeriod(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });
      },
      { interval: 250, timeout: 20_000 },
    );
  });
});
