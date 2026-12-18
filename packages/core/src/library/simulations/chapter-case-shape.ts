import { type ChapterCase, type ChapterCaseMove } from "../steps/contract/chapter-case-content";
import { type SituationOperation } from "../steps/contract/simulation-content";
import { caseSituation } from "./chapter-case-situation";
import {
  type SituationShapeIssue,
  isReservedName,
  need,
  operationIssues,
} from "./situation-shape-parts";

export const CASE_NAME_PATTERN = /\{\{(?<slotId>[\w-]+)\}\}/gu;

function meterIssues(value: ChapterCase): SituationShapeIssue[] {
  return value.meters.flatMap((meter, index) =>
    need(!isReservedName(meter.id), `"${meter.id}" is a reserved name`, ["meters", index]),
  );
}

function jumpIssues(
  operation: SituationOperation,
  { beatIndex, move, value }: { beatIndex: number; move: ChapterCaseMove; value: ChapterCase },
  path: SituationShapeIssue["path"],
): SituationShapeIssue[] {
  if (operation.op === "end") {
    return need(
      value.outcomes.some((outcome) => outcome.id === operation.outcome),
      `Choice "${move.id}" leads to "${operation.outcome}", which doesn't exist`,
      path,
    );
  }

  if (operation.op !== "goto") {
    return [];
  }

  const target = value.beats.findIndex((item) => item.id === operation.beat);

  return [
    ...need(
      target !== -1,
      `Choice "${move.id}" leads to "${operation.beat}", which doesn't exist`,
      path,
    ),
    ...need(target === -1 || target > beatIndex, "A path loops back to an earlier decision", path),
  ];
}

function moveIssues(value: ChapterCase): SituationShapeIssue[] {
  const situation = caseSituation(value);
  const names = new Set(value.meters.map((meter) => meter.id));

  return value.beats.flatMap((beat, beatIndex) =>
    beat.moves.flatMap((move, moveIndex) => {
      const path = ["beats", beatIndex, "moves", moveIndex];

      return move.ops.flatMap((operation) =>
        operation.op === "goto" || operation.op === "end"
          ? jumpIssues(operation, { beatIndex, move, value }, path)
          : operationIssues({ inMove: true, operation, scope: { names, path }, situation }),
      );
    }),
  );
}

function referenceIssues(value: ChapterCase): SituationShapeIssue[] {
  const team = new Set(value.team.map((slot) => slot.id));
  const skills = new Set(value.skills.map((skill) => skill.id));

  return value.beats.flatMap((beat, beatIndex) => {
    const path = ["beats", beatIndex];

    return [
      ...beat.messages.flatMap((message) =>
        need(
          team.has(message.from),
          `A message is from "${message.from}", who isn't on the team`,
          path,
        ),
      ),
      ...beat.moves.flatMap((move) => [
        ...move.replies.flatMap((reply) =>
          need(
            team.has(reply.from),
            `A reply is from "${reply.from}", who isn't on the team`,
            path,
          ),
        ),
        ...move.notes.flatMap((note) =>
          need(skills.has(note.skill), `A note trains unknown skill "${note.skill}"`, path),
        ),
      ]),
      ...need(
        beat.moves.some((move) => move.quality === "strong") &&
          beat.moves.some((move) => move.quality !== "strong"),
        `Decision "${beat.id}" needs a strong choice and at least one that isn't`,
        [...path, "moves"],
      ),
    ];
  });
}

function caseIssues(value: ChapterCase): SituationShapeIssue[] {
  const slotIds = new Set(value.team.map((slot) => slot.id));
  const beatIds = new Set(value.beats.map((beat) => beat.id));

  const noted = new Set(
    value.beats.flatMap((beat) =>
      beat.moves.flatMap((move) => move.notes.map((note) => note.skill)),
    ),
  );

  const unknownNames = [...JSON.stringify(value).matchAll(CASE_NAME_PATTERN)]
    .map((match) => match.groups?.slotId ?? "")
    .filter((slotId) => !slotIds.has(slotId));

  return [
    ...need(
      !value.outcomes.some((outcome) => beatIds.has(outcome.id)),
      "An ending has the same id as a decision",
      ["outcomes"],
    ),
    ...need(
      value.team.filter((slot) => slot.ai).length <= 1,
      "At most one colleague is an AI assistant",
      ["team"],
    ),
    ...[...new Set(unknownNames)].map((slotId) => ({
      message: `"{{${slotId}}}" names someone who isn't on the team`,
      path: ["team"],
    })),
    ...value.skills.flatMap((skill) =>
      need(noted.has(skill.id), `No decision trains skill "${skill.id}"`, ["skills"]),
    ),
  ];
}

/** Cheap structural checks every parse runs; `validateChapterCase` proves every path. */
export function getChapterCaseShapeIssues(value: ChapterCase): SituationShapeIssue[] {
  return [
    ...caseIssues(value),
    ...meterIssues(value),
    ...moveIssues(value),
    ...referenceIssues(value),
  ];
}
