import { prisma } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { askZoonk } from "./ask-zoonk";

const CLASS = { grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] } as const;

function readAsked(schoolId: string) {
  return prisma.feedback.findMany({
    select: { message: true },
    where: { context: { equals: `/schools/${schoolId}`, path: ["url"] } },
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
      askZoonk({ message: "Ava can't log in.", schoolId: school.schoolId, topic: "problem" }),
    ).resolves.toBe(true);

    await expect(readAsked(school.schoolId)).resolves.toStrictEqual([
      { message: "… can't log in." },
    ]);
  });

  it("never says it comes from a school that isn't theirs", async () => {
    const [school, other] = await Promise.all([
      makeOneSchool({ classes: [CLASS] }),
      makeOneSchool({ classes: [CLASS] }),
    ]);

    await school.signIn();
    await askZoonk({ message: "Our invoice is wrong.", schoolId: other.schoolId });

    await expect(readAsked(other.schoolId)).resolves.toStrictEqual([]);
  });
});
