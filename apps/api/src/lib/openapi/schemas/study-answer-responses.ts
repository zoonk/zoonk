import { studySessionErrorCodes } from "../../study-session-errors";
import { conflictResponse } from "./responses";

export const studyAnswerConflictResponse = {
  ...conflictResponse,
  description: `Already answered or block not started. Error codes: ${studySessionErrorCodes.alreadyAnswered}, ${studySessionErrorCodes.blockNotActive}.`,
} as const;
