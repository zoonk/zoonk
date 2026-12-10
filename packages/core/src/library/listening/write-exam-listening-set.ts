import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import {
  EXAM_LISTENING_QUESTION_FORMATS,
  type ListeningQuestion,
  toListeningItem,
} from "@zoonk/ai/tasks/listening/listening-set-schema";
import { writeListeningSet } from "@zoonk/ai/tasks/listening/write-listening-set";
import { logWarning } from "@zoonk/utils/logger";
import { type ItemSetToStore, type WrittenSetItem } from "../items/create-item-set";
import { toListeningContent } from "./listening-content";

type ListeningSetPart = { count: number; plays: 1 | 2; task: string };

type ListeningSetSkill = { description: string; name: string; skillId: string };

function getSkillId({
  question,
  skills,
}: {
  question: ListeningQuestion;
  skills: readonly [ListeningSetSkill, ...ListeningSetSkill[]];
}): string {
  return (skills[question.skill - 1] ?? skills[0]).skillId;
}

/** Internal workflow bridge for shared Library content; contains no learner's words. */
export async function writeExamListeningSet({
  analytics,
  exam,
  language,
  part,
  scriptLanguage,
  serviceTier,
  skills,
}: {
  analytics?: AiGenerationContext;
  exam: { blueprintId: string; name: string };
  language: string;
  part: ListeningSetPart;
  scriptLanguage: string;
  serviceTier?: ServiceTier;
  skills: readonly ListeningSetSkill[];
}): Promise<ItemSetToStore<WrittenSetItem> | "flawed" | null> {
  const [firstSkill, ...otherSkills] = skills;

  if (!firstSkill) {
    return null;
  }

  const written = await writeListeningSet(
    {
      accents: [],
      analytics: { ...analytics, contentScope: "shared" },
      count: part.count,
      exam: exam.name,
      formats: EXAM_LISTENING_QUESTION_FORMATS,
      language,
      level: null,
      plays: part.plays,
      scriptLanguage,
      serviceTier,
      skills,
      task: part.task,
    },
    false,
  );

  const { problems, set } = written.data;

  if (problems.length > 0) {
    logWarning("A listening draft has flaws:", problems);
    return "flawed";
  }

  const listed = [firstSkill, ...otherSkills] as const;

  return {
    content: toListeningContent({ plays: part.plays, scriptLanguage, set, task: part.task }),
    examBlueprintId: exam.blueprintId,
    items: set.questions.map((question) => ({
      format: question.format,
      item: toListeningItem(question),
      skillId: getSkillId({ question, skills: listed }),
    })),
    kind: "audio",
    language,
    optionLanguage: scriptLanguage,
    provenance: written.provenance,
  };
}
