import { type TeamsJob } from "@zoonk/core/teams/jobs";
import { getWorkflowMetadata } from "workflow";
import { underHold } from "../brands/under-hold";
import {
  endWordsWritingStep,
  readWordsToWriteStep,
  saveWrittenWordsStep,
  writeWordLinesStep,
} from "./steps/words-steps";

/** People read the company's own words until all of them are there in theirs. */
export async function writeWords({
  holdId,
  language,
  organizationId,
  trainingId,
}: Extract<TeamsJob, { job: "writeWords" }>): Promise<void> {
  const { workflowRunId } = getWorkflowMetadata();
  const given = { language, organizationId, trainingId };

  try {
    await underHold(holdId, async (onMade) => {
      const asked = await readWordsToWriteStep(given);

      if (!asked) {
        return;
      }

      const { calls, ...of } = asked;

      const written = await Promise.all(
        calls.map((lines) =>
          writeWordLinesStep({
            analytics: holdId ? { holdId } : undefined,
            language,
            lines,
            organizationId,
            workflowRunId,
          }),
        ),
      );

      if (await saveWrittenWordsStep({ ...given, asked: of, lines: written.flat() })) {
        onMade();
      }
    });
  } finally {
    await endWordsWritingStep(given);
  }
}
