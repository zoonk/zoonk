import { type ExamOutline } from "@zoonk/ai/tasks/curriculum/exam-outline";
import { getWrittenTaskOptions } from "../../exams/_utils/written-tasks";
import { listChoiceGroups } from "../../exams/choices/choice-groups";
import { getExamDomainGroups } from "../../plans/path/exam-domain-size";
import { type ExamStructure, topicFrequencySchema } from "../exams/blueprint-contract";
import { getGroupLabel } from "../exams/group-label";
import { getSubjectQuestions } from "../exams/subject-questions";
import { listOwnTopicLevels } from "../exams/topic-frequency";
import { type LearnerExamBlueprint, readLearnerExamStructure } from "../exams/words/learner-exam";

function toExamNotes(structure: ExamStructure | undefined): string[] {
  if (!structure) {
    return [];
  }

  const scoring = structure.mock?.scoring.description;

  return [
    ...structure.formats.map((format) => `Format: ${format.description}`),
    scoring ? `Scoring: ${scoring}` : "",
    ...structure.rules.map((rule) => `Rule: ${rule.text}`),
  ].filter((note) => note.trim().length > 0);
}

export function toExamOutline(
  blueprint: Pick<
    LearnerExamBlueprint,
    "name" | "officialName" | "officialRole" | "structure" | "topicFrequency"
  >,
): ExamOutline {
  const structure = readLearnerExamStructure(blueprint);
  const frequency = topicFrequencySchema.safeParse(blueprint.topicFrequency).data ?? [];

  const choices = structure ? listChoiceGroups(structure) : [];
  const writtenTasks = structure ? getWrittenTaskOptions(structure) : [];

  const takenOf = (name?: string | null) => {
    const choice = choices.find((item) => item.name === name);

    return choice
      ? {
          choiceTake: choice.take,
          ...(choice.fewest < choice.take && { choiceFewest: choice.fewest }),
        }
      : {};
  };

  const subjects = structure
    ? structure.subjects.map((subject) => {
        const topicGroups = getExamDomainGroups(subject.topicGroups);

        return {
          choiceGroup: subject.choiceGroup ?? null,
          ...takenOf(subject.choiceGroup),
          group: getGroupLabel({ structure, subject }),
          name: subject.name,
          ...(subject.onlyFor && { onlyFor: subject.onlyFor }),
          questions: getSubjectQuestions({ structure, subject }),
          shortName: subject.shortName ?? null,
          ...(topicGroups.length > 0 && { topicGroups }),
          topics: subject.topics,
          weight: subject.weight,
          writtenTasks: writtenTasks
            .filter((task) => task.subjects.includes(subject.name))
            .map((task) => task.description),
        };
      })
    : [];

  const looked = structure ? listOwnTopicLevels({ structure, topicFrequency: [] }) : [];

  return {
    name: blueprint.name,
    notes: toExamNotes(structure ?? undefined),
    subjects,
    topicFrequency: [...frequency, ...looked].map(({ level, subject, topic }) => ({
      level,
      subject,
      topic,
    })),
    ...(writtenTasks.length > 0 && { writtenTasks }),
  };
}
