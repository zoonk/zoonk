import "server-only";
import { formatExamName } from "../exams/exam-name";
import { getSharedExamNotice } from "../library/exams/exam-identity";
import { getRepairActor } from "./_utils/repair-actor";

export type ExamReadingRepair =
  | { status: "forbidden" | "missingScope" | "notFound" | "unauthorized" }
  | { exam: string; status: "preview" | "start" };

/**
 * A change to how notices are read reaches a stored exam only when its notice is read again, so a
 * release that ships one re-reads the exams it fixes, as Admin's "Read notice again" does. A preview
 * names the exam and starts nothing; applying needs the repair scope. A re-read of the same notice
 * keeps the stored mock's, formats', rules' and dates' facts its own reading missed.
 */
export async function repairExamReading({
  apply,
  examBlueprintId,
}: {
  apply: boolean;
  examBlueprintId: string;
}): Promise<ExamReadingRepair> {
  const { actor, audit } = await getRepairActor({
    apply,
    event: "staff.exam-reading-repair",
    target: { examBlueprintId },
  });

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const notice = await getSharedExamNotice(examBlueprintId);

  if (!notice) {
    audit({ status: "notFound" });
    return { status: "notFound" };
  }

  const status = apply ? "start" : "preview";
  audit({ status });

  return { exam: formatExamName(notice.identity), status };
}
