import { formatExamName } from "@zoonk/core/exams/exam-name";
import { type ExamIdentity } from "@zoonk/core/library/exams/exam-identity";
import { isContradiction } from "@zoonk/core/library/exams/reading-check";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { extractBlueprint } from "./steps/extract-blueprint-step";
import { type KnownReading, findNamedReadingStep } from "./steps/find-exam-step";
import { readNoticeRolesStep } from "./steps/notice-roles-step";
import { setAsideNoticeStep } from "./steps/save-blueprint-step";

async function extractBlueprintWithCorrections(input: Parameters<typeof extractBlueprint>[0]) {
  const first = await extractBlueprint(input);

  const contradiction =
    first.wholeExamSubjects ?? first.problems?.find((problem) => isContradiction(problem));

  const isCorrected = input.corrections?.some((problem) => isContradiction(problem));

  // A reading whose counts contradict the exam's is worth one more reading told what they are,
  // since a planner would teach every version or specialty as compulsory.
  return contradiction && !isCorrected
    ? extractBlueprint({ ...input, corrections: first.problems ?? [contradiction] })
    : first;
}

/** Refusing a notice leaves its learners without their exam, so a second model has to agree. */
async function findRoleInNotice(input: Parameters<typeof readNoticeRolesStep>[0]) {
  const first = await readNoticeRolesStep(input);
  return first.asked.length > 0 ? first : readNoticeRolesStep({ ...input, confirm: true });
}

export type NoticeInput = {
  identity: ExamIdentity;
  input: Omit<Parameters<typeof extractBlueprint>[0], "exam">;
  isNew: boolean;
};

/** Nobody said which of the notice's jobs the exam is for, so its reading doesn't wait to hear them. */
async function readWholeNotice({ identity, input, isNew }: NoticeInput) {
  const exam = formatExamName(identity);

  const [reading, found] = await Promise.all([
    extractBlueprintWithCorrections({ ...input, exam }),
    // They only say what the exam's page is for, so a reading is saved without them. The cheap model
    // sometimes leaves jobs out, and one job of several would name the whole notice.
    readNoticeRolesStep({ ...input, confirm: true, exam, role: null }).catch(
      async (error: unknown) => {
        await reportFromWorkflow("Reading the jobs of an exam's notice failed", { error });
        return null;
      },
    ),
  ]);

  return {
    identity: isNew && found ? { ...identity, role: found.role } : identity,
    reading,
    roles: found?.roles ?? [],
  };
}

/**
 * Null when the notice doesn't have the exam's role: asked for it anyway, the reading takes the
 * closest one's subjects as its own. A new reading goes by the notice's name for the role, never the
 * learner's words, and the exam may have been read for it under that name already.
 */
async function readNoticeForRole({
  identity,
  input,
  isNew,
  notDownloaded,
  role,
}: NoticeInput & { notDownloaded: readonly string[]; role: string }) {
  const found = await findRoleInNotice({ ...input, exam: identity.name, role });

  if (found.asked.length === 0) {
    // A part that couldn't be downloaded may have the role, so the next check looks again.
    if (found.sourceHash && notDownloaded.length === 0) {
      await setAsideNoticeStep({ identity, sourceHash: found.sourceHash });
    }

    return null;
  }

  const named = isNew ? { ...identity, role: found.role } : identity;
  const known = named.role === role ? null : await findNamedReadingStep(named);

  if (known) {
    return { known };
  }

  return {
    identity: named,
    reading: await extractBlueprintWithCorrections({ ...input, exam: formatExamName(named) }),
    roles: found.roles,
  };
}

/** A learner's own upload is read for whatever role they gave: asked for the notice, they'd bring it back. */
export async function readNotice(notice: NoticeInput & { notDownloaded: readonly string[] }) {
  const { identity, input } = notice;
  const { ownerId, role } = identity;

  if (ownerId) {
    const exam = formatExamName(identity);

    return {
      identity,
      reading: await extractBlueprintWithCorrections({ ...input, exam }),
      roles: [],
    };
  }

  return role ? readNoticeForRole({ ...notice, role }) : readWholeNotice(notice);
}

/** What a notice says that isn't stored yet. */
export type NewReading = Exclude<
  NonNullable<Awaited<ReturnType<typeof readNotice>>>,
  { known: KnownReading }
>;
