import "server-only";
import { checkOpen } from "../access/check-open";
import { workInSchool } from "../access/work-in-school";
import { type TakenWork, finishSchoolWork } from "../due/school-due";
import { fillWords, getFamilyWords } from "../messages/family-words/family-words";
import { getSchoolLanguage, readChildNames } from "../messages/read-message";
import { listFamilies, writeMessage } from "../messages/write-message";
import { holdAbsence } from "./settle-absence";

export const TELL_WORK = "tellAbsence";

/**
 * Writes the one message about an absence nobody explained, with a copy for each adult who may hear about the
 * child now, and owes its sending. All of it or nothing, so whoever does it again finds it done.
 */
export async function tellAbsence({
  rowId,
  schoolId,
}: Pick<TakenWork, "rowId" | "schoolId">): Promise<void> {
  await workInSchool(schoolId, async ({ db, school }) => {
    const absence = await holdAbsence(db, rowId);
    const asked = { action: "change", area: "messages", audiences: ["staff"] } as const;

    if (absence?.state === "asked" && checkOpen(school, asked) === "open") {
      const language = getSchoolLanguage(school);
      const { recipients } = await listFamilies(db, [absence.personId]);
      const [child = ""] = await readChildNames(db, [absence.personId]);

      await writeMessage({
        db,
        dueAt: new Date(),
        message: {
          aboutId: absence.personId,
          absenceId: rowId,
          asks: { kind: "absence" },
          isUrgent: true,
          language,
          senderId: null,
          words: fillWords(getFamilyWords(language).away, { child }),
        },
        recipients,
        school,
      });
    }

    await finishSchoolWork(db, { kind: TELL_WORK, rowId });
  });
}
