import { type ClaimSubject } from "../../entitlements/_utils/find-sponsor";
import { type TutorSubject } from "./tutor-subject";

/** The lesson or goal a question is about, for whoever pays its answer. */
export function toTutorClaimSubject({
  goalId,
  subject,
}: {
  goalId: string | null;
  subject: TutorSubject;
}): ClaimSubject {
  return { goalId, lessonId: subject.kind === "lesson" ? subject.lesson.id : null };
}
