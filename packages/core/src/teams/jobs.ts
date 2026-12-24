
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/**
 * Who pays for something written, named by whoever asked and kept with the work. `free` is the one course of
 * somebody alone, and `zoonk` what we write ahead for every company.
 */
const payerSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("company"), organizationId: uuidSchema() }),
  z.object({ kind: z.literal("free"), organizationId: uuidSchema(), trainingId: uuidSchema() }),
  z.object({ kind: z.literal("zoonk") }),
]);

export type WritingPayer = z.infer<typeof payerSchema>;

/** `holdId` is what the company's bill set aside for it, and null when no company pays. */
const heldLessonSchema = z.object({ holdId: uuidSchema().nullable(), lessonId: uuidSchema() });

export type HeldLesson = z.infer<typeof heldLessonSchema>;

/**
 * Work a write of Teams owes, one member for each kind. They share the follow-up kind `teams`, so a new one
 * needs no migration: add it here, its key below and its run in the API's `teams-job-workflow.ts`.
 */
export const teamsJobSchema = z.discriminatedUnion("job", [
  /** Adds a list of people, or undoes one, whichever was asked last. */
  z.object({ job: z.literal("movePeople"), listId: uuidSchema(), organizationId: uuidSchema() }),
  /** Plays a situation twenty times against three made-up trainees. `hash` is the page it was asked for. */
  z.object({
    hash: z.string(),
    holdId: uuidSchema(),
    job: z.literal("testSituation"),
    organizationId: uuidSchema(),
    situationId: uuidSchema(),
  }),
  /** Ends a practice call at its latest hour, for one whose browser vanished. */
  z.object({
    connectionId: uuidSchema(),
    deadlineAt: z.iso.datetime(),
    job: z.literal("endCall"),
    organizationId: uuidSchema(),
  }),
  /** Something courses asked for was turned off or taken away, so what waited only for it is done. */
  z.object({ job: z.literal("finishWaiting"), organizationId: uuidSchema() }),
  /** Gives something to more people than one write holds, or gives them its new day. */
  z.object({
    assignmentId: uuidSchema(),
    isRedated: z.boolean().optional(),
    job: z.literal("giveToAll"),
    organizationId: uuidSchema(),
  }),
  /** Names a course's lessons, then writes every one. */
  z.object({
    courseId: uuidSchema(),
    holdId: uuidSchema().nullable(),
    job: z.literal("writeCourse"),
    payer: payerSchema,
    requestId: uuidSchema(),
  }),
  /** Says a course in one more language, or brings that language up to date. */
  z.object({
    courseId: uuidSchema(),
    holdId: uuidSchema().nullable(),
    job: z.literal("writeLanguage"),
    payer: payerSchema,
    requestId: uuidSchema(),
  }),
  z.object({
    /** They're written already, and each keeps the screens it has until the new ones are there. */
    again: z.boolean().default(false),
    /** The course read against its documents' rules once they're written. */
    courseId: uuidSchema().nullable(),
    job: z.literal("writeLessons"),
    lessons: z.array(heldLessonSchema).min(1),
    requestId: uuidSchema(),
  }),
]);

export type TeamsJob = z.infer<typeof teamsJobSchema>;

/**
 * What this job takes turns for, or null for one that runs once however many times it's asked. These bring something to
 * how it is when they run, and the run that's working may have read it before this ask. So each ask has a run of its
 * own, after the ones before it.
 */
export function getTeamsJobTurn(job: TeamsJob): string | null {
  // Giving something and giving it a new day share their turns.
  if (job.job === "giveToAll") {
    return `${job.job}:${job.assignmentId}`;
  }

  return job.job === "finishWaiting" || job.job === "movePeople" ? getTeamsJobKey(job) : null;
}

/** While it's owed, the course's lessons are being named. */
export function getCourseWritingKey(courseId: string): string {
  return `writeCourse:${courseId}`;
}

/** Asked again under the same key while it waits, it's the same work. */
export function getTeamsJobKey(job: TeamsJob): string {
  switch (job.job) {
    case "movePeople":
      return `${job.job}:${job.listId}`;
    case "testSituation":
      return `${job.job}:${job.situationId}:${job.hash}`;
    case "endCall":
      return `${job.job}:${job.connectionId}`;
    case "finishWaiting":
      return `${job.job}:${job.organizationId}`;
    case "giveToAll":
      return `${job.job}:${job.assignmentId}${job.isRedated ? ":day" : ""}`;
    case "writeCourse":
      return getCourseWritingKey(job.courseId);
    case "writeLanguage":
      return `${job.job}:${job.courseId}`;
    case "writeLessons":
      return `${job.job}:${job.requestId}`;
    default:
      return job satisfies never;
  }
}
