import {
  type Situation,
  type SituationChoice,
  type SituationRecord,
} from "../steps/contract/simulation-content";
import {
  type Scope,
  type SituationShapeIssue,
  TURN_VARIABLE,
  baseNames,
  inputIssues,
  need,
  operationIssues,
  placeholders,
  predicateIssues,
} from "./situation-shape-parts";

function choiceIssues(
  situation: Situation,
  choices: readonly SituationChoice[],
  path: Scope["path"],
): SituationShapeIssue[] {
  return choices.flatMap((choice, index) => {
    const beat = situation.beats.find((item) => item.id === choice.beat);
    const move = beat?.moves.find((item) => item.id === choice.move);
    const where = [...path, index];

    if (!move) {
      return [{ message: `Choice ${choice.beat}/${choice.move} names no move`, path: where }];
    }

    return Object.keys(choice.inputs).flatMap((key) =>
      need(
        move.inputs.some((input) => input.id === key),
        `Choice ${choice.beat}/${choice.move} sets unknown input "${key}"`,
        where,
      ),
    );
  });
}

function turnIssues(situation: Situation): SituationShapeIssue[] {
  const base = new Set(baseNames(situation));

  return Object.entries(situation.eachTurn).flatMap(([place, operations]) =>
    operations.flatMap((operation) =>
      operationIssues({
        inMove: false,
        operation,
        scope: { names: base, path: ["eachTurn", place] },
        situation,
      }),
    ),
  );
}

function recordIssues(
  record: SituationRecord,
  quantityIds: ReadonlySet<string>,
  index: number,
): SituationShapeIssue[] {
  const path = ["records", index];
  const { carry, start } = record;

  return [
    ...need(
      quantityIds.has(record.target),
      `Record "${record.id}" adds to unknown "${record.target}"`,
      path,
    ),
    ...need(
      !start || (start.remaining <= start.count && start.count <= record.maxCount),
      `Record "${record.id}" starts with more turns left than it runs`,
      path,
    ),
    ...need(
      !carry || (carry.amount.min <= carry.amount.max && carry.maxRemaining <= record.maxCount),
      `Record "${record.id}" carries an empty range or more turns than it runs`,
      path,
    ),
  ];
}

function quantityIssues(situation: Situation): SituationShapeIssue[] {
  const quantityIds = new Set(situation.quantities.map((item) => item.id));

  return [
    ...situation.quantities.flatMap((quantity, index) =>
      need(
        quantity.min <= quantity.start && quantity.start <= quantity.max,
        `Quantity "${quantity.id}" starts outside its range`,
        ["quantities", index],
      ),
    ),
    ...situation.records.flatMap((record, index) => recordIssues(record, quantityIds, index)),
    ...situation.readings.flatMap((reading, index) => [
      ...need(
        quantityIds.has(reading.quantity),
        `Reading "${reading.id}" reads unknown "${reading.quantity}"`,
        ["readings", index],
      ),
      ...need(
        reading.turn === undefined || reading.turn < situation.turns.length,
        `Reading "${reading.id}" is past the last turn`,
        ["readings", index],
      ),
    ]),
  ];
}

function outcomeIssues(situation: Situation): SituationShapeIssue[] {
  const base = new Set(baseNames(situation));
  const last = situation.outcomes.length - 1;

  return [
    ...need(
      situation.outcomes.some((outcome) => outcome.kind === "bite"),
      "A situation needs a bite outcome",
      ["outcomes"],
    ),
    ...situation.outcomes.flatMap((outcome, index) => [
      ...(outcome.when
        ? predicateIssues(outcome.when, { names: base, path: ["outcomes", index] })
        : []),
      ...need(
        Boolean(outcome.when) || index === last,
        "Only the last outcome may leave out its condition",
        ["outcomes", index],
      ),
      ...placeholders(`${outcome.title} ${outcome.text}`).flatMap((name) =>
        need(name === TURN_VARIABLE || base.has(name), `Outcome text names unknown "{${name}}"`, [
          "outcomes",
          index,
        ]),
      ),
    ]),
  ];
}

function shownIssues(situation: Situation): SituationShapeIssue[] {
  const { view } = situation;
  const readingIds = new Set(situation.readings.map((item) => item.id));

  switch (view.kind) {
    case "ledger":
      return [
        ...need(
          situation.facts.some((fact) => fact.id === view.fact),
          `View reads unknown fact "${view.fact}"`,
          ["view"],
        ),
        ...need(
          situation.quantities.some((quantity) => quantity.id === view.quantity),
          `View reads unknown quantity "${view.quantity}"`,
          ["view"],
        ),
      ];
    case "conversation":
      return view.readings.flatMap((id) =>
        need(readingIds.has(id), `view reads unknown reading "${id}"`, ["view"]),
      );
    case "drawing": {
      const names = new Set([...baseNames(situation), TURN_VARIABLE]);

      return view.items.flatMap((item, index) =>
        item.when
          ? need(names.has(item.when.name), `Drawing reads unknown "${item.when.name}"`, [
              "view",
              "items",
              index,
            ])
          : [],
      );
    }
    default:
      return view satisfies never;
  }
}

function viewIssues(situation: Situation): SituationShapeIssue[] {
  const readingIds = new Set(situation.readings.map((item) => item.id));

  return [
    ...shownIssues(situation),
    ...situation.wayBack.readings.flatMap((id) =>
      need(readingIds.has(id), `wayBack reads unknown reading "${id}"`, ["wayBack"]),
    ),
  ];
}

function pathIssues(situation: Situation): SituationShapeIssue[] {
  return [
    ...choiceIssues(situation, situation.paths.tempting, ["paths", "tempting"]),
    ...choiceIssues(situation, situation.paths.sound, ["paths", "sound"]),
    ...need(
      situation.paths.tempting.some((choice) => choice.tagged),
      "The tempting path tags the moves that cause the bite",
      ["paths", "tempting"],
    ),
  ];
}

function ruleIssues(situation: Situation): SituationShapeIssue[] {
  const base = baseNames(situation);
  const readingIds = new Set(situation.readings.map((item) => item.id));
  const moveIds = new Set(situation.beats.flatMap((beat) => beat.moves.map((move) => move.id)));

  return situation.ruleSlots.flatMap((slot, index) => {
    const path = ["ruleSlots", index];

    return [
      ...slot.triggers.flatMap((trigger) =>
        need(moveIds.has(trigger.move), `Rule trigger "${trigger.id}" names no move`, path),
      ),
      ...slot.actions.flatMap((action) => [
        ...inputIssues(action.input, path),
        ...action.ops.flatMap((operation) =>
          operationIssues({
            inMove: false,
            operation,
            scope: { names: new Set([...base, action.input.id]), path },
            situation,
          }),
        ),
      ]),
      ...need(
        readingIds.has(slot.readout.reading),
        `Rule readout reads unknown "${slot.readout.reading}"`,
        path,
      ),
      ...choiceIssues(situation, slot.practice.choices, [...path, "practice"]),
    ];
  });
}

function twistIssues(situation: Situation): SituationShapeIssue[] {
  const readingIds = new Set(situation.readings.map((item) => item.id));
  const outcomeIds = new Set(situation.outcomes.map((item) => item.id));
  const factIds = new Set(situation.facts.map((item) => item.id));

  return situation.twists.flatMap((twist, index) => {
    const path = ["twists", index];

    const facts = Object.keys(twist.facts).flatMap((id) =>
      need(factIds.has(id), `Twist changes unknown fact "${id}"`, path),
    );

    if (twist.kind === "plan") {
      return [
        ...facts,
        ...twist.accept.flatMap((id) =>
          need(outcomeIds.has(id), `Twist accepts unknown outcome "${id}"`, path),
        ),
      ];
    }

    return [
      ...facts,
      ...need(readingIds.has(twist.reading), `Twist reads unknown "${twist.reading}"`, path),
      ...choiceIssues(situation, twist.choices, [...path, "choices"]),
    ];
  });
}

export function situationReferenceIssues(situation: Situation): SituationShapeIssue[] {
  return [
    ...turnIssues(situation),
    ...quantityIssues(situation),
    ...outcomeIssues(situation),
    ...viewIssues(situation),
    ...pathIssues(situation),
    ...ruleIssues(situation),
    ...twistIssues(situation),
  ];
}
