import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { isUuid } from "@zoonk/utils/uuid";

/** A large school's rows take a while, and stopping halfway would only undo it. */
const TIMEOUT_MS = 600_000;

/** Each before what it points at. The test holds this list to every closed table there is. */
export const DELETED_IN_ORDER = [
  "work_answers",
  "works",
  "masteries",
  "marks",
  "term_results",
  "mark_columns",
  "assignments",
  "attendance_marks",
  "attendance_rolls",
  "class_sessions",
  "message_deliveries",
  "school_messages",
  "absences",
  "concerns",
  "meeting_slots",
  "person_notes",
  "school_consents",
  "contacts",
  "guardians",
  "school_receipts",
  "school_roles",
  "enrollments",
  "class_subjects",
  "school_classes",
  "school_years",
  "school_imports",
  "school_people",
  "own_lessons",
  "teaching_plans",
  "curriculum_item_lessons",
  "curriculum_item_skills",
  "curriculum_items",
  "curriculum_frameworks",
  "reading_texts",
  "school_history",
] as const;

function deleteTables(tx: TransactionClient, schoolId: string): Promise<unknown> {
  return DELETED_IN_ORDER.reduce<Promise<unknown>>(
    (earlier, table) =>
      earlier.then(() =>
        tx.$executeRawUnsafe(`DELETE FROM ${table} WHERE school_id = $1::uuid`, schoolId),
      ),
    Promise.resolve(),
  );
}

/**
 * Deletes one school and everything it holds, its history included. The one file that becomes the owner of
 * the schools' tables, which no row security holds back, so it names its school in each statement.
 *
 * It asks nobody: whoever calls it has already checked who asked, that nothing holds the records, and that
 * its files are gone. A school with a contract stays until that's settled, since the contract points at it.
 */
export async function deleteSchool(schoolId: string): Promise<void> {
  if (!isUuid(schoolId) || schoolId === SHARED_LIBRARY) {
    throw new Error("A school's id is needed to delete one.");
  }

  await prisma.$transaction(
    async (tx) => {
      const mine = { where: { schoolId } };

      // Sessions and keys first, so nobody is still inside while their records go.
      await tx.schoolSession.deleteMany(mine);
      await tx.schoolKey.deleteMany(mine);
      await tx.schoolLogin.deleteMany(mine);
      await tx.schoolDue.deleteMany(mine);
      await tx.schoolAgreement.deleteMany(mine);

      await tx.$executeRaw`SELECT set_config('role', 'zoonk_schools_owner', true)`;
      await deleteTables(tx, schoolId);
      await tx.$executeRaw`SELECT set_config('role', 'none', true)`;

      await tx.school.delete({ where: { id: schoolId } });
      await tx.organization.delete({ where: { id: schoolId } });
    },
    { timeout: TIMEOUT_MS },
  );
}
