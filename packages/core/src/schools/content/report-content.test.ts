import { randomUUID } from "node:crypto";
import { db, jsonAt } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeCurriculum } from "../_test-utils/followed-items";
import { makeOneSchool } from "../_test-utils/one-school";
import { reportContent } from "./report-content";

const CLASS = { grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] } as const;

async function askedAbout() {
  const [school, { itemIds }] = await Promise.all([
    makeOneSchool({ classes: [CLASS] }),
    makeCurriculum({ items: 1 }),
  ]);

  const [itemId = ""] = itemIds;

  const readReports = () =>
    db.query.feedback.findMany({
      columns: { message: true },
      where: { RAW: (row) => jsonAt(row.context, ["url"]).eq(`/library/${itemId}`) },
    });

  return { itemId, readReports, school };
}

describe("saying what's wrong with what we wrote", () => {
  beforeEach(() => {
    vi.mocked(sendEmail).mockResolvedValue({ data: Response.json({ ok: true }), error: null });
  });

  it("reaches our team without a student's name", async () => {
    const { itemId, readReports, school } = await askedAbout();
    await school.signIn();

    await expect(
      reportContent(
        {
          classSubjectId: school.subjectId("6A", "math"),
          itemId,
          message: "Step 3 is wrong, Ava found it.",
        },
        "web",
      ),
    ).resolves.toBe(true);

    await expect(readReports()).resolves.toStrictEqual([
      { message: "Item 1: Step 3 is wrong, … found it." },
    ]);
  });

  it("refuses somebody who isn't in the school, and an item that isn't ours", async () => {
    const [{ itemId, readReports, school }, other] = await Promise.all([
      askedAbout(),
      makeOneSchool({ classes: [CLASS] }),
    ]);

    await school.signIn();

    await expect(
      reportContent(
        { classSubjectId: school.subjectId("6A", "math"), itemId: randomUUID(), message: "Wrong." },
        "web",
      ),
    ).resolves.toBe(false);

    await expect(
      reportContent(
        { classSubjectId: other.subjectId("6A", "math"), itemId, message: "Wrong." },
        "web",
      ),
    ).resolves.toBe(false);

    await expect(readReports()).resolves.toStrictEqual([]);
  });
});
