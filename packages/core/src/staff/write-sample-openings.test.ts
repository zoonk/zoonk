import { STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { type GoalKind, prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import { openingCourseFixture } from "../goals/_test-utils/opening-course";
import { writeSampleOpenings } from "./write-sample-openings";

async function signInCli(scopes = [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE]) {
  const user = await userFixture({ role: "admin" });
  const { accessToken } = await cliTokenFixture({ scopes, user });
  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
}

const language = "nso";
const languages = [language];

async function followedCourse({
  goals,
  kind,
  targetLanguage = null,
  title,
  written,
}: {
  goals: number;
  kind: GoalKind;
  targetLanguage?: string | null;
  title: string;
  written: boolean;
}) {
  const user = await userFixture();

  const opening = await openingCourseFixture({
    chapters: [{ written }],
    format: targetLanguage ? "language" : "core",
    language,
    targetLanguage,
    title,
  });

  await Promise.all(
    Array.from({ length: goals }, () =>
      goalFixture({ kind, primaryCourseId: opening.course.id, userId: user.id }),
    ),
  );

  return opening.chapters[0]?.lessons[0]?.id ?? "";
}

describe(writeSampleOpenings, () => {
  it("lists the shelf once written, and writes only the unwritten openings it lists", async () => {
    const [italian, portuguese, biology, spanish] = await Promise.all([
      followedCourse({
        goals: 2,
        kind: "language",
        targetLanguage: "it",
        title: "Italian",
        written: true,
      }),
      followedCourse({ goals: 2, kind: "exam", title: "Portuguese", written: false }),
      followedCourse({ goals: 1, kind: "learn", title: "Biology", written: false }),
      followedCourse({
        goals: 3,
        kind: "exam",
        targetLanguage: "es",
        title: "Spanish",
        written: true,
      }),
    ]);

    await signInCli([STAFF_READ_SCOPE]);

    await expect(writeSampleOpenings({ apply: false, languages })).resolves.toMatchObject({
      estimatedCostUsd: 1.2,
      shelves: [
        {
          language,
          rows: [
            { course: "Italian", kind: "language", lessonId: italian, state: "written" },
            { course: "Portuguese", kind: "exam", lessonId: portuguese, state: "toWrite" },
            { course: "Biology", kind: "learn", lessonId: biology, state: "toWrite" },
          ],
        },
      ],
      status: "preview",
      toWrite: [portuguese, biology],
    });

    await expect(
      writeSampleOpenings({ apply: true, languages, lessonIds: [portuguese] }),
    ).resolves.toStrictEqual({ status: "missingScope" });

    await signInCli();

    await expect(
      writeSampleOpenings({ apply: true, languages, lessonIds: [portuguese, spanish] }),
    ).resolves.toMatchObject({ lessonIds: [spanish], status: "notPreviewed" });

    await expect(
      writeSampleOpenings({ apply: true, languages, lessonIds: [portuguese, italian] }),
    ).resolves.toMatchObject({
      skipped: [italian],
      status: "start",
      writing: [{ forExam: true, lessonId: portuguese }],
    });

    await prisma.lesson.update({
      data: { contentRunId: "wrun_portuguese", contentStatus: "running" },
      where: { id: portuguese },
    });

    await expect(
      writeSampleOpenings({ apply: true, languages, lessonIds: [portuguese, biology] }),
    ).resolves.toMatchObject({
      skipped: [portuguese],
      status: "start",
      writing: [{ forExam: false, lessonId: biology }],
    });
  });
});
