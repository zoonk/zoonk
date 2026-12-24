import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { isUuid } from "@zoonk/utils/uuid";
import { deleteAsOwner } from "../data/as-owner";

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
  "record_holds",
  "school_join_asks",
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
  "training_lessons",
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

/** What was paid stays for our own books, without a name, a phone or a file of anyone's. */
async function settleContracts(tx: TransactionClient, organizationId: string): Promise<void> {
  await tx.contractPayment.updateMany({
    data: { fileName: null, fileUrl: null },
    where: { contract: { organizationId } },
  });

  await tx.organizationContract.updateMany({
    data: {
      askedFor: null,
      contactEmail: null,
      contactName: null,
      contactPhone: null,
      contactRole: null,
      fileName: null,
      fileUrl: null,
      notes: null,
    },
    where: { organizationId },
  });
}

/** The name that signed or paid stays with what it paid. One that never did leaves nothing. */
async function deleteOrganization(tx: TransactionClient, id: string): Promise<void> {
  const contracts = await tx.organizationContract.count({ where: { organizationId: id } });

  if (contracts === 0) {
    await tx.organization.deleteMany({ where: { id, stripeCustomerId: null } });
  }
}

/**
 * Deletes one school and everything it holds, its history included. No row security holds this back, so each
 * statement names its school.
 *
 * It asks nobody: whoever calls it has already checked who asked, that nothing holds the records, and that
 * its files are gone.
 */
export async function deleteSchool(schoolId: string): Promise<void> {
  if (!isUuid(schoolId) || schoolId === SHARED_LIBRARY) {
    throw new Error("A school's id is needed to delete one.");
  }

  await deleteAsOwner(
    async (db) => {
      for (const table of DELETED_IN_ORDER) {
        // oxlint-disable-next-line no-await-in-loop -- Each before what it points at.
        await db.$executeRawUnsafe(`DELETE FROM ${table} WHERE school_id = $1::uuid`, schoolId);
      }
    },
    {
      after: async (tx) => {
        await tx.school.delete({ where: { id: schoolId } });
        await settleContracts(tx, schoolId);
        await deleteOrganization(tx, schoolId);
      },
      before: async (tx) => {
        const mine = { where: { schoolId } };

        // Sessions and keys first, so nobody is still inside while their records go.
        await tx.schoolSession.deleteMany(mine);
        await tx.schoolKey.deleteMany(mine);
        await tx.schoolLogin.deleteMany(mine);
        await tx.schoolDue.deleteMany(mine);
        await tx.schoolAgreement.deleteMany(mine);
      },
    },
  );
}
