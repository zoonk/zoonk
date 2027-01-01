import { normalizeString } from "@zoonk/utils/string";
import { isObjectiveSection, isQuestionSubject } from "../../exams/mocks/written-subject";
import { type BlueprintContent } from "./blueprint-contract";
import { isObjectiveFormat } from "./format-shares";

const TEST = "(?:exam|examen|esame|epreuve|prova|provas|prueba|pruebas|questoes|questions|test)";

const ANSWERED_BY_CHOICE = [
  "objetivas?",
  "objective",
  "multiple[ -]choice",
  "multipla escolha",
  "opcion multiple",
  "choix multiples?",
  "(?:risposta|scelta) multipla",
].join("|");

const OBJECTIVE_TEST_NAME = new RegExp(
  String.raw`^(?:${TEST} (?:(?:a|de) )?)?(?:${ANSWERED_BY_CHOICE})(?:[ -]${TEST})?(?: \(p?\d+\))?$`,
  "u",
);

/** Says how a test is answered and nothing it asks, so it names no subject a learner could study. */
export function namesOnlyObjectiveTest({
  name,
  topics,
}: {
  name: string;
  topics: readonly string[];
}): boolean {
  return topics.length === 0 && OBJECTIVE_TEST_NAME.test(normalizeString(name));
}

function statesObjectiveQuestions({ edition, structure }: BlueprintContent): boolean {
  const sections = structure.mock?.sections ?? [];

  return (
    edition.questionCount !== null ||
    (structure.mock?.totalQuestions ?? null) !== null ||
    sections.some((section) => section.questions && isObjectiveSection(section)) ||
    structure.formats.some((format) => isObjectiveFormat(format.kind))
  );
}

type Subject = BlueprintContent["structure"]["subjects"][number];

function saysWhatItAsks({ questions, topics, weight }: Subject): boolean {
  return topics.length > 0 || questions !== null || weight !== null;
}

/**
 * Nothing says what the objective test asks. A reading that lists the test itself as a subject
 * found no subjects for it, so names beside it with no topics, questions or weight, such as the
 * jobs a news article announces, don't count as its subjects.
 */
export function isObjectiveTestUnread(content: BlueprintContent): boolean {
  const { structure } = content;
  const { subjects } = structure;
  const named = subjects.filter((subject) => !namesOnlyObjectiveTest(subject));
  const listsTest = named.length < subjects.length;

  return (
    subjects.length > 0 &&
    !named.some(
      (subject) =>
        isQuestionSubject({ structure, subject }) && (!listsTest || saysWhatItAsks(subject)),
    ) &&
    statesObjectiveQuestions(content)
  );
}
