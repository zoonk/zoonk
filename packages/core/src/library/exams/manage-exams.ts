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

/** A learner's own exam is never staff's to merge. */
async function findSharedExam(examId: string): Promise<Exam | null> {
  const exam = isUuid(examId) ? await findExam(examId) : null;
  return exam?.visibility === "public" ? exam : null;
}

async function findJob(examBlueprintId: string) {
  return isUuid(examBlueprintId) ? findSharedReading(examBlueprintId) : null;
}

/** One exam stored under two names: everything of `fromId` goes to `intoId`. */
export async function mergeExamForAdmin({
  approval,
  fromId,
  intoId,
}: {
  approval?: PasskeyAssertion;
  fromId: string;
  intoId: string;
}): Promise<ExamWriteResult> {
  const gate = await approveStaffWrite({ approval, write: { fromId, intoId, kind: "mergeExam" } });

  if (gate.status !== "ready") {
    return gate;
  }

  const [from, into] = await Promise.all([findSharedExam(fromId), findSharedExam(intoId)]);

  if (!from || !into) {
    return { status: "notFound" };
  }

  return from.id === into.id
    ? { status: "invalid" }
    : {
        ...(await joinExams({ fromId: from.id, intoId: into.id })),
        examId: into.id,
        status: "done",
      };
}

/** One job, phase or paper read twice: the learners of `fromId` study `intoId` from now on. */
export async function mergeExamJobForAdmin({
  approval,
  fromId,
  intoId,
}: {
  approval?: PasskeyAssertion;
  fromId: string;
  intoId: string;
}): Promise<ExamWriteResult> {
  const gate = await approveStaffWrite({
    approval,
    write: { fromId, intoId, kind: "mergeExamJob" },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const [from, into] = await Promise.all([findJob(fromId), findJob(intoId)]);

  if (!from || !into) {
    return { status: "notFound" };
  }

  return from.id === into.id || from.examId !== into.examId
    ? { status: "invalid" }
    : { ...(await joinExamJobs({ from, into })), examId: into.examId, status: "done" };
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
    : { ...(await moveExamJob({ exam: into, reading })), examId: into.id, status: "done" };
}
