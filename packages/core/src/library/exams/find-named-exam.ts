import "server-only";
import { db } from "@zoonk/db";
import { ANY_COUNTRY } from "@zoonk/utils/countries";
import { normalizeString } from "@zoonk/utils/string";
import { formatExamName } from "../../exams/exam-name";
import { isCurrentEdition } from "./blueprint-reading";

/** Internal workflow bridge. A stored exam by the name staff see it by, whose notice is still current. */
export async function findNamedExam({
  country,
  name,
}: {
  country: string;
  name: string;
}): Promise<string | null> {
  const exams = await db.query.examBlueprints.findMany({
    columns: { examDate: true, id: true, name: true, role: true },
    orderBy: { updatedAt: "desc" },
    where: {
      country: { in: [ANY_COUNTRY, country] },
      ownerId: { isNull: true },
      visibility: "public",
    },
  });

  const named = exams.find(
    (exam) =>
      normalizeString(formatExamName(exam)) === normalizeString(name) &&
      isCurrentEdition({ blueprint: exam, now: new Date() }),
  );

  return named?.id ?? null;
}
