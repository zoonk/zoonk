import { db, jsonAt } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { askZoonk } from "./ask-zoonk";

const CLASS = { grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] } as const;

function readAsked(schoolId: string) {
  return db.query.feedback.findMany({
    columns: { message: true },
    where: { RAW: (row) => jsonAt(row.context, ["schoolId"]).eq(schoolId) },
  });
}

describe("writing to our team from a school", () => {
  beforeEach(() => {
    vi.mocked(sendEmail).mockResolvedValue({ data: Response.json({ ok: true }), error: null });
  });

  it("says which school and leaves its people's names there", async () => {
    const school = await makeOneSchool({ classes: [CLASS] });
    await school.signIn();

    await expect(
      askZoonk(
        { message: "Ava can't log in.", schoolId: school.schoolId, topic: "problem" },
        "web",
      ),
    ).resolves.toBe(true);

    await expect(readAsked(school.schoolId)).resolves.toStrictEqual([
      { message: "… can't log in." },
    ]);
  });

  it("refuses to write for a school that isn't theirs", async () => {
    const [school, other] = await Promise.all([
      makeOneSchool({ classes: [CLASS] }),
      makeOneSchool({ classes: [CLASS] }),
    ]);

    await school.signIn();

    await expect(
      askZoonk({ message: "Our invoice is wrong.", schoolId: other.schoolId }, "web"),
    ).resolves.toBe(false);

    await expect(readAsked(other.schoolId)).resolves.toStrictEqual([]);
  });
});
