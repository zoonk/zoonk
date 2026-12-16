type StepStatus = "started" | "completed" | "error";

/** `declined`: the request was too harmful to answer, and nothing was made for it. */
type WorkflowErrorReason =
  | "aiGenerationFailed"
  | "contentValidationFailed"
  | "declined"
  | "notFound";

export type StepStreamMessage<TStep extends string = string> = {
  /** Server epoch milliseconds at report time, not replay time; absent on older runs. */
  at?: number;
  entityId?: string;
  /** The goal's first lesson, on `writeFirstLesson` and `firstLessonReady`. */
  lessonId?: string;
  /** The first lesson's title, on `writeFirstLesson`. */
  lessonTitle?: string;
  /** How long the first lesson takes, on `writeFirstLesson`. */
  lessonMinutes?: number;
  reason?: WorkflowErrorReason;
  /** A skill `buildSkillGraph` just wrote, in the order written; a graph written again repeats them. */
  skillName?: string;
  warmUpId?: string;
  status: StepStatus;
  step: TStep;
};

export const WORKFLOW_ERROR_STEP = "workflowError" as const;
