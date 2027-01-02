import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { listPlanShares } from "../../library/exams/subject-shares";
import { listChoiceGroups, listCountedSubjects } from "../choices/choice-groups";
import { type ExamWorth } from "../exam-worth-contract";
import { isWrittenSubject } from "../mocks/written-subject";
import { countStatedQuestions } from "./count-stated-questions";
import { subjectLabels } from "./subject-labels";
import { sumKnown } from "./sum-known";

/**
 * What an exam's subjects count in a plan, the most first, which is where it starts. Empty unless
 * that's known of every subject asked in questions and some count more, so none looks worth less than
 * it is. The places of a choice still open are one subject, whichever options the learner picks.
 */
export function listSubjectWorth(structure: ExamStructure): ExamWorth {
  const shares = listPlanShares(structure);
  const counted = new Set(listCountedSubjects(structure));
  const open = new Set(listChoiceGroups(structure).map(({ name }) => name));
  const label = subjectLabels({ areas: [], subjects: structure.subjects });

  const places = structure.subjects.flatMap((subject, index) => {
    const { choiceGroup, name } = subject;

    return counted.has(subject) && !isWrittenSubject({ structure, subject })
      ? [
          {
            name: choiceGroup && open.has(choiceGroup) ? choiceGroup : label(name),
            questions: countStatedQuestions({ structure, subject }),
            share: shares[index] ?? null,
          },
        ]
      : [];
  });

  const asked = [...Map.groupBy(places, ({ name }) => name)].map(([name, members]) => ({
    name,
    questions: sumKnown(members.map(({ questions }) => questions)),
    share: sumKnown(members.map(({ share }) => share)),
  }));

  const known = asked.flatMap(({ share, ...subject }) =>
    share === null ? [] : [{ ...subject, share }],
  );

  const tellsApart = new Set(known.map(({ share }) => share)).size > 1;

  return known.length === asked.length && tellsApart
    ? known.toSorted((first, second) => second.share - first.share)
    : [];
}
