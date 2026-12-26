import { checkCitedFacts } from "@zoonk/ai/tasks/research/check-cited-facts";
import { checkExamReading } from "@zoonk/ai/tasks/research/check-exam-reading";
import { extractQuestionFormats } from "@zoonk/ai/tasks/research/extract-question-formats";
import { taskResult } from "@zoonk/testing/task-result";
import { vi } from "vitest";

export function mockCleanReading({ unsupported }: { unsupported?: string } = {}) {
  vi.mocked(extractQuestionFormats).mockResolvedValue(taskResult([]));

  vi.mocked(checkExamReading).mockResolvedValue(
    taskResult({ missingSubjects: [], statedCounts: [] }),
  );

  vi.mocked(checkCitedFacts).mockImplementation(async ({ facts }) =>
    taskResult({ supportedIds: facts.map(({ id }) => id).filter((id) => id !== unsupported) }),
  );
}
