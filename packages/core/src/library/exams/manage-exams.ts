import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type Exam } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { findSharedReading } from "./exam-identity";
import { addSharedExam, findExam } from "./find-exam";
import { listExamReadings } from "./find-exam-job";
import { joinExamJobs, joinExams, moveExamJob } from "./join-exams";

export type ExamWriteResult =
  | StaffWriteHold
  | { examId: string; learners: number; status: "done" }
  | { status: "forbidden" | "invalid" | "notFound" | "unauthorized" };

/**
 * A learner's own exam is never staff's to merge, and one merged since staff approved this write is
 * another exam than the one they saw.
 */
export async function findSharedExam(examId: string): Promise<Exam | null> {
  const exam = isUuid(examId) ? await findExam(examId) : null;
  return exam?.id === examId && exam.visibility === "public" ? exam : null;
}

/** A write another one got ahead of changed nothing, so staff look again. */
function toWriteResult(examId: string, written: { learners: number } | null): ExamWriteResult {
  return written ? { ...written, examId, status: "done" } : { status: "notFound" };
}

async function findJob(examBlueprintId: string) {
  return isUuid(examBlueprintId) ? findSharedReading(examBlueprintId) : null;
}

type Merge = { approval?: PasskeyAssertion; fromId: string; intoId: string };

/** One exam stored under two names: everything of `fromId` goes to `intoId`. */
export async function mergeExamForAdmin({ approval, ...ids }: Merge): Promise<ExamWriteResult> {
  const gate = await approveStaffWrite({ approval, write: { ...ids, kind: "mergeExam" } });

  if (gate.status !== "ready") {
    return gate;
  }

  const [from, into] = await Promise.all([findSharedExam(ids.fromId), findSharedExam(ids.intoId)]);

  if (!from || !into) {
    return { status: "notFound" };
  }

  return from.id === into.id
    ? { status: "invalid" }
    : toWriteResult(into.id, await joinExams({ fromId: from.id, intoId: into.id }));
}

/**
 * One job, phase or paper read twice: the learners of `fromId` study `intoId` from now on. Read in
 * two languages, it's two copies for the people of each.
 */
export async function mergeExamJobForAdmin({ approval, ...ids }: Merge): Promise<ExamWriteResult> {
  const gate = await approveStaffWrite({ approval, write: { ...ids, kind: "mergeExamJob" } });

  if (gate.status !== "ready") {
    return gate;
  }

  const [from, into] = await Promise.all([findJob(ids.fromId), findJob(ids.intoId)]);

  if (!from || !into) {
    return { status: "notFound" };
  }

  const isOneJob = from.examId === into.examId && from.language === into.language;

  return from.id === into.id || !isOneJob
    ? { status: "invalid" }
    : toWriteResult(into.examId, await joinExamJobs({ from, into }));
}

/** A job, phase or paper read for the wrong exam, which goes to another one, or to a new one by `name`. */
export async function moveExamJobForAdmin({
  approval,
  examBlueprintId,
  intoId = null,
  name = null,
}: {
  approval?: PasskeyAssertion;
  examBlueprintId: string;
  intoId?: string | null;
  name?: string | null;
}): Promise<ExamWriteResult> {
  const gate = await approveStaffWrite({
    approval,
    write: { examBlueprintId, intoId, kind: "moveExamJob", name },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const reading = await findJob(examBlueprintId);

  if (!reading) {
    return { status: "notFound" };
  }

  const { country, examId, language } = reading;
  const siblings = await listExamReadings({ examId, languages: [language] });

  // The exam's last one leaves nothing behind for its page: merging the exam moves that too.
  if (siblings.length === 1) {
    return { status: "invalid" };
  }

  const newName = name?.trim();

  const into = newName
    ? await addSharedExam({ country, language, name: newName })
    : await findSharedExam(intoId ?? "");

  if (!into) {
    return { status: "notFound" };
  }

  return into.id === examId
    ? { status: "invalid" }
    : toWriteResult(into.id, await moveExamJob({ exam: into, reading }));
}
