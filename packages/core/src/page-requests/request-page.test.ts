import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { courseBandsFixture } from "@zoonk/testing/fixtures/library-chapters";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { normalizeString } from "@zoonk/utils/string";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { signInStaffWithPasskey, withApproval } from "../_test-utils/staff-approval";
import { askApi } from "../follow-ups/ask-api";
import { MASTERY_LEVELS } from "../library/courses/course-levels";
import { checkFreshness } from "../library/exams/check-freshness";
import { findOrCreateExamPage } from "./exam-page-row";
import { beginPageRequest, listOwedPageRequests, settlePageRequest } from "./page-request-runs";
import { publishPage } from "./publish-page";
import { requestPage } from "./request-page";

vi.mock("../follow-ups/ask-api", () => ({ askApi: vi.fn(async () => ({ started: true })) }));

const courseInput = (name: string) => ({
  country: null,
  kind: "course" as const,
  language: "pt" as const,
  name,
  noticeUrl: null,
});

const newName = () => `Física ${randomUUID()}`;

async function libraryCourse(name: string, levels = MASTERY_LEVELS) {
  const organization = await aiOrganizationFixture();

  const course = await courseFixture({
    imageUrl: "https://example.com/physics.webp",
    isPublished: true,
    landingPage: { audience: [], outcomes: [], valueProposition: "Explain how things move" },
    language: "pt",
    normalizedTitle: normalizeString(name),
    organizationId: organization.id,
    title: name,
    visibility: "public",
  });

  const bands = await courseBandsFixture({ courseId: course.id, levels });

  return { ...course, lessonIds: bands.map(({ lesson }) => lesson.id) };
}

function writeLessons(lessonIds: string[]) {
  return db
    .update(tables.lessons)
    .set({ contentStatus: "completed" })
    .where(matching.lessons({ id: { in: lessonIds } }));
}

async function readRequest(name: string) {
  return foundRow(
    await db.query.pageRequests.findFirst({ where: { normalizedName: normalizeString(name) } }),
  );
}

function checkExam(examBlueprintId: string) {
  return checkFreshness({ target: { examBlueprintId, kind: "exam" } });
}

describe("asking for a page", () => {
  beforeEach(() => {
    vi.mocked(askApi).mockClear();
  });

  it("starts one run for a page asked for twice, and only for staff with a passkey", async () => {
    const input = courseInput(newName());

    const learner = await userFixture();
    mockSession(learner.id);

    await expect(requestPage({ input })).resolves.toStrictEqual({ status: "forbidden" });

    const { key } = await signInStaffWithPasskey();

    await expect(requestPage({ input })).resolves.toMatchObject({ status: "approvalNeeded" });

    const ask = () => withApproval(key, (approval) => requestPage({ approval, input }));

    await expect(ask()).resolves.toStrictEqual({ status: "making" });
    await expect(ask()).resolves.toStrictEqual({ status: "making" });

    expect(askApi).toHaveBeenCalledOnce();

    // A run that died says nothing, so an old request can be asked for again.
    const { id } = await readRequest(input.name);
    const owedAt = new Date(Date.now() - 2 * MS_PER_HOUR);
    await db.update(tables.pageRequests).set({ owedAt }).where(eq(tables.pageRequests.id, id));

    await expect(ask()).resolves.toStrictEqual({ status: "making" });
    expect(askApi).toHaveBeenCalledTimes(2);
  });

  it("gives back a course that exists without a passkey or a run, and says when it isn't finished", async () => {
    const [whole, partial] = [newName(), newName()];

    const [{ lessonIds }] = await Promise.all([
      libraryCourse(whole),
      libraryCourse(partial, ["beginner"]),
    ]);

    await signInStaffWithPasskey();

    // Whoever starts from it would wait for a first lesson nobody wrote.
    await expect(requestPage({ input: courseInput(whole) })).resolves.toMatchObject({
      page: { missing: "lessons", open: true },
      status: "exists",
    });

    await writeLessons(lessonIds);

    await expect(requestPage({ input: courseInput(whole) })).resolves.toMatchObject({
      page: { missing: null, open: true, title: whole },
      status: "exists",
    });

    await expect(requestPage({ input: courseInput(partial) })).resolves.toMatchObject({
      page: { missing: "page", open: true },
      status: "exists",
    });

    // Nothing is left to finish on a whole one, so asking to never pays for it again.
    await expect(requestPage({ finish: true, input: courseInput(whole) })).resolves.toMatchObject({
      status: "exists",
    });

    expect(askApi).not.toHaveBeenCalled();
  });

  it("keeps a page owed until its opening is written, and only its own run settles it", async () => {
    const name = newName();
    const { key } = await signInStaffWithPasskey();
    await withApproval(key, (approval) => requestPage({ approval, input: courseInput(name) }));

    const { id: requestId } = await readRequest(name);
    const course = await libraryCourse(name);

    await beginPageRequest({ requestId, runId: "lost" });
    await beginPageRequest({ requestId, runId: "current" });
    await settlePageRequest({ requestId, runId: "lost", state: "failed" });

    await expect(readRequest(name)).resolves.toMatchObject({ state: "making" });

    const ready = { courseId: course.id, requestId, runId: "current", state: "ready" as const };
    await settlePageRequest({ ...ready, owes: true });

    await expect(readRequest(name)).resolves.toMatchObject({ state: "ready" });
    await expect(listOwedPageRequests()).resolves.toContain(requestId);

    await settlePageRequest(ready);

    await expect(listOwedPageRequests()).resolves.not.toContain(requestId);
    await expect(beginPageRequest({ requestId, runId: "again" })).resolves.toBeNull();
  });
});

describe("an exam's page", () => {
  it("has one page per language, hidden until its copy is written", async () => {
    await aiOrganizationFixture();
    const blueprint = await examBlueprintFixture({ language: "en" });
    const key = { examBlueprintId: blueprint.id, language: "en" };

    const [first, second] = await Promise.all([
      findOrCreateExamPage(key),
      findOrCreateExamPage(key),
    ]);

    expect(second).toBe(first);

    await publishPage(first);

    const read = () => db.query.courses.findFirst({ where: { id: first } }).then(foundRow);

    await expect(read()).resolves.toMatchObject({ isPublished: false });

    await db
      .update(tables.courses)
      .set({ description: "Everything the exam asks." })
      .where(eq(tables.courses.id, first));

    await publishPage(first);

    await expect(read()).resolves.toMatchObject({ format: "exam", isPublished: true });
  });

  it("keeps its notice checked before anyone studies for it", async () => {
    const examDate = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);

    const [withPage, without] = await Promise.all([
      examBlueprintFixture({ examDate, language: "en" }),
      examBlueprintFixture({ examDate, language: "en" }),
    ]);

    await courseFixture({
      examBlueprintId: withPage.id,
      format: "exam",
      isPublished: true,
      visibility: "public",
    });

    // Neither has a notice address: the page's exam gets as far as looking for it.
    await expect(checkExam(withPage.id)).resolves.toMatchObject({ reason: "noUrl" });
    await expect(checkExam(without.id)).resolves.toMatchObject({ reason: "noLearners" });
  });
});
