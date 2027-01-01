import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { listPlanShares } from "../../library/exams/subject-shares";
import { listCountedSubjects } from "../choices/choice-groups";
import { type ExamWorth } from "../exam-worth-contract";
import { isWrittenSubject } from "../mocks/written-subject";
import { countStatedQuestions } from "./count-stated-questions";
import { subjectLabels } from "./subject-labels";

/**
 * What an exam's subjects count, the most first, which is where plans start. Empty unless the notice
 * says it of every subject asked in questions and some count more, so none looks worth less than it
 * is. An option stands for its choice, whichever the learner picks.
 */
export function listSubjectWorth(structure: ExamStructure): ExamWorth {
  const shares = listPlanShares(structure);
  const counted = new Set(listCountedSubjects(structure));
  const label = subjectLabels({ areas: [], subjects: structure.subjects });

  const asked = structure.subjects.flatMap((subject, index) =>
    counted.has(subject) && !isWrittenSubject({ structure, subject })
      ? [
          {
            name: subject.choiceGroup ?? label(subject.name),
            questions: countStatedQuestions({ structure, subject }),
            share: shares[index] ?? null,
          },
        ]
      : [],
  );

  const known = asked.flatMap(({ share, ...subject }) =>
    share === null ? [] : [{ ...subject, share }],
  );

  const tellsApart = new Set(known.map(({ share }) => share)).size > 1;

  return known.length === asked.length && tellsApart
    ? known.toSorted((first, second) => second.share - first.share)
    : [];
}
