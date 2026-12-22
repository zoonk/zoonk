import { type SceneFields, type SceneRow, type SceneVariant } from "../scene-contract";
import { effects, reference, same } from "./scene-evidence";
import { features } from "./scene-kit";

function combinations(count: number) {
  return Array.from({ length: 2 ** count }, (_, i) => i.toString(2).padStart(count, "0"));
}

function variantProblem(fields: SceneFields, start: string, variant: SceneVariant) {
  const { things, switches, timing } = fields;

  const keys = timing === "predict" ? [start] : combinations(switches.length);

  if (
    !combinations(switches.length).includes(start) ||
    variant.rows.length !== keys.length ||
    !keys.every((key) => variant.rows.some((item) => item.positions === key))
  ) {
    return "Give exactly one row per reachable setting, including the start, or only the assigned case for a prediction.";
  }

  if (
    variant.causes.some((i) => !things[i]) ||
    new Set(variant.causes).size !== variant.causes.length
  ) {
    return "Causes must be distinct zero-based thing indexes.";
  }

  if (
    timing === "observe" &&
    (!variant.rows.some((item) => item.fair) || variant.rows.every((item) => item.fair))
  ) {
    return "An observation needs both fair and unfair rows.";
  }

  for (const row of variant.rows) {
    const error = rowProblem(fields, variant, row);

    if (error) {
      return error;
    }
  }

  return null;
}

function rowProblem(fields: SceneFields, variant: SceneVariant, row: SceneRow) {
  const { things, timing } = fields;

  if (
    row.states.length !== things.length ||
    things.some(({ item }, i) => features[item][row.states[i] ?? -1] === undefined)
  ) {
    return "Give each thing a state that its kit item draws.";
  }

  if (timing === "predict") {
    if (!row.fair || variant.causes.length > 0) {
      return "Predictions use the drawn outcome only. Set fair true and causes empty.";
    }

    if (things[1]?.item === "moon" && row.states[1] !== Number(row.positions)) {
      return "Only the Moon behind the barrier stays dark.";
    }

    return null;
  }

  return observationProblem(fields, variant, row);
}

function observationProblem(fields: SceneFields, variant: SceneVariant, row: SceneRow) {
  const action = fields.switches[0]?.kind === "action";

  if (action) {
    if (row.fair !== !row.positions.includes("0")) {
      return "Only the completed action row is submittable.";
    }

    if (
      row.states.some((state, i) =>
        row.positions[i] === "0"
          ? state !== 0
          : state !== variant.rows.find((item) => !item.positions.includes("0"))?.states[i],
      )
    ) {
      return "Each action changes only its own resting person.";
    }
  }

  if (!action && (row.fair !== (Number(row.positions) === 1) || variant.causes.length === 0)) {
    return "A free test needs a cause and is fair only nearby without wind.";
  }

  const agrees = same(effects(fields, variant, row), variant.causes);

  if (row.fair && !agrees) {
    return "Every fair row must change exactly the things with the cause.";
  }

  if (!action && !row.fair && agrees && variant.causes.length > 0) {
    return "An unfair switch setting cannot support the right conclusion.";
  }

  return null;
}

function contrastProblem(fields: SceneFields, variants: SceneVariant[]) {
  const groups = Map.groupBy(variants, (variant) =>
    variant.rows
      .filter((row) => row.positions.endsWith("0"))
      .map((row) => `${row.positions}:${row.states.join(",")}`)
      .toSorted()
      .join("|"),
  );

  for (const group of groups.values()) {
    const causes = new Set(
      group.map((variant) => variant.causes.toSorted((left, right) => left - right).join(",")),
    );

    if (causes.size < 2) {
      return "For each reference drawing move the cause between interchangeable things.";
    }

    const changes = group.flatMap((variant) =>
      variant.rows
        .filter((item) => item.fair)
        .map((row) => ({ base: reference(fields, variant, row), row })),
    );

    const steps = changes.flatMap(({ row, base }) =>
      row.states.map((state, i) => state - (base.states[i] ?? 0)).filter(Boolean),
    );

    if (new Set(steps).size !== 1 || steps.some((step) => step <= 0)) {
      return "Use the same positive step in every variant.";
    }

    if (
      !changes.some(
        ({ row }) => row.states.filter((state) => state === Math.max(...row.states)).length > 1,
      )
    ) {
      return "The most tilted strips must tie in at least one near case per reference.";
    }
  }

  return null;
}

function peopleProblem({ things, switches, rounds, timing }: SceneFields) {
  if (
    timing !== "observe" ||
    rounds.length !== 1 ||
    switches.map((control) => control.kind).join(",") !== "action,action" ||
    things.map((thing) => thing.item).join(",") !== "personA,personB" ||
    rounds.some((round) => round.start !== "00" || round.variants.length !== 1)
  ) {
    return "Use one action per person starting at rest, with one fixed outcome.";
  }

  return null;
}

function setupProblem({ things, switches, rounds, timing }: SceneFields) {
  if (timing === "predict") {
    if (
      new Set(rounds.map((item) => item.start)).size !== rounds.length ||
      rounds.some((item) => item.variants.length !== 1)
    ) {
      return "Assign distinct fixed cases to prediction rounds.";
    }

    if (
      !(
        things.every((thing) => thing.item === "indicator") &&
        switches.every((control) => control.kind === "switch")
      ) &&
      !(
        things.map((thing) => thing.item).join(",") === "sun,moon" &&
        switches.length === 1 &&
        switches[0]?.kind === "barrier"
      )
    ) {
      return "Predict illumination using the Sun, Moon or indicators.";
    }
  } else if (
    (switches.length === 2 && switches[0]?.kind !== "fan") ||
    switches.at(-1)?.kind !== "distance" ||
    things.some((thing) => thing.item !== "strip")
  ) {
    return "Observe strips against the far position of the last distance switch.";
  }

  return null;
}

export function sceneProblem(fields: SceneFields) {
  const { things, switches, rounds, timing } = fields;

  if (fields.labels || rounds.some((item) => item.views || item.variants.length === 0)) {
    return "Only core supplies drawings and answer labels.";
  }

  if (new Set(things.map((thing) => thing.name.trim())).size !== things.length) {
    return "Name each thing distinctly.";
  }

  const action = switches.some((control) => control.kind === "action");

  const shapeError = action ? peopleProblem(fields) : setupProblem(fields);

  if (shapeError) {
    return shapeError;
  }

  if (switches.some((control) => control.options[0] === control.options[1])) {
    return "Give each position a distinct name.";
  }

  for (const round of rounds) {
    for (const variant of round.variants) {
      const error = variantProblem(fields, round.start, variant);

      if (error) {
        return error;
      }
    }

    if (timing === "observe" && !action) {
      const error = contrastProblem(fields, round.variants);

      if (error) {
        return error;
      }
    }
  }

  return null;
}
