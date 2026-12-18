import { type Situation } from "../steps/contract/simulation-content";
import { situationReferenceIssues } from "./situation-references";
import {
  type SituationShapeIssue,
  baseNames,
  inputIssues,
  isOnSteps,
  isReservedName,
  need,
  operationIssues,
} from "./situation-shape-parts";

export { type SituationShapeIssue } from "./situation-shape-parts";

function nameIssues(situation: Situation): SituationShapeIssue[] {
  const inputNames = situation.beats.flatMap((beat) =>
    beat.moves.flatMap((move) => move.inputs.map((input) => input.id)),
  );

  const ruleInputs = situation.ruleSlots.flatMap((slot) =>
    slot.actions.map((action) => action.input.id),
  );

  const names = [...baseNames(situation), ...new Set([...inputNames, ...ruleInputs])];

  return names.flatMap((name, index) => [
    ...need(!isReservedName(name), `"${name}" is a reserved name`, []),
    ...need(names.indexOf(name) === index, `Name "${name}" is used twice`, []),
  ]);
}

function factIssues(situation: Situation): SituationShapeIssue[] {
  return situation.facts.flatMap((fact, index) =>
    need(
      !Array.isArray(fact.value) || fact.value.length === situation.turns.length,
      `Fact "${fact.id}" needs one value per turn`,
      ["facts", index],
    ),
  );
}

/** A carried range lists every value a world may bring in, so it needs at least one. */
function carryIssues(situation: Situation): SituationShapeIssue[] {
  const ranges = [
    ...situation.quantities.flatMap((quantity, index) =>
      quantity.carry
        ? [{ id: quantity.id, path: ["quantities", index], range: quantity.carry }]
        : [],
    ),
    ...situation.records.flatMap((record, index) =>
      record.carry ? [{ id: record.id, path: ["records", index], range: record.carry.amount }] : [],
    ),
  ];

  return ranges.flatMap(({ id, path, range }) =>
    need(
      range.min <= range.max && isOnSteps(range.max, range),
      `"${id}" carries a range that needs max - min to be whole steps`,
      path,
    ),
  );
}

function beatIssues(situation: Situation): SituationShapeIssue[] {
  const base = baseNames(situation);

  return situation.beats.flatMap((beat, beatIndex) => {
    const path = ["beats", beatIndex];
    const previous = situation.beats[beatIndex - 1];

    const moves = beat.moves.flatMap((move, moveIndex) => {
      const movePath = [...path, "moves", moveIndex];
      const names = new Set([...base, ...move.inputs.map((input) => input.id)]);

      return [
        ...move.inputs.flatMap((input) => inputIssues(input, movePath)),
        ...move.ops.flatMap((operation) => [
          ...operationIssues({
            inMove: true,
            operation,
            scope: { names, path: movePath },
            situation,
          }),
          ...need(
            operation.op !== "goto" ||
              situation.beats.findIndex((item) => item.id === operation.beat) > beatIndex,
            `Move "${move.id}" may only go to a later beat`,
            movePath,
          ),
        ]),
      ];
    });

    return [
      ...need(beat.turn < situation.turns.length, `Beat "${beat.id}" is past the last turn`, path),
      ...need(!previous || previous.turn <= beat.turn, "Beats go in turn order", path),
      ...moves,
    ];
  });
}

/** Cheap structural checks every parse runs; `validateSituation` proves the rest by running it. */
export function getSituationShapeIssues(situation: Situation): SituationShapeIssue[] {
  return [
    ...nameIssues(situation),
    ...factIssues(situation),
    ...carryIssues(situation),
    ...beatIssues(situation),
    ...situationReferenceIssues(situation),
  ];
}
