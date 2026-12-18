import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { getActivityExpected } from "@zoonk/core/library/activities/activity-expected";
import { type ActivityExpectedAnswer } from "@zoonk/core/library/activities/activity-expected-answer";
import { type ActivityStepContent } from "@zoonk/core/library/activities/activity-templates";
import { findMoleculeStructure } from "@zoonk/core/library/activities/templates/_utils/molecule-structure";

const PITCH_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

function patternSolution(content: ActivityStepContent): string | null {
  const { fields } = content;
  return "solution" in fields && typeof fields.solution === "string" ? fields.solution : null;
}

function interactionAnswer({
  content,
  expected,
}: {
  content: ActivityStepContent;
  expected: ActivityExpectedAnswer;
}): ActivityAnswer | null {
  switch (expected.kind) {
    case "timeline":
      return {
        kind: "timeline",
        placements: expected.targets.map(({ id, year }) => ({ id, year })),
      };
    case "assignment":
    case "curveShift":
    case "grid":
    case "links":
    case "order":
    case "output":
    case "selection":
      return expected;
    case "formula":
    case "regex": {
      const pattern = patternSolution(content);
      return pattern === null ? null : { kind: "pattern", pattern };
    }
    case "pitchClasses":
      return {
        kind: "notes",
        notes: expected.pitchClasses.map((pitch) => PITCH_NAMES[pitch] ?? "C"),
      };
    case "rhythm":
      return { kind: "rhythm", tapTimesMs: expected.tapTimesMs };
    case "rows":
      return { columns: expected.columns, kind: "rows", rows: expected.rows };
    case "molecule": {
      const built = findMoleculeStructure(expected.elements);
      return built ? { atoms: [...built.atoms], bonds: [...built.bonds], kind: "molecule" } : null;
    }
    default:
      return null;
  }
}
/** An activity's answer that the check marks right, as the preview holds it. */
export function activityAnswer(content: ActivityStepContent): ActivityAnswer | null {
  const expected = getActivityExpected(content);

  return expected?.kind === "interaction"
    ? interactionAnswer({ content, expected: expected.answer })
    : expected;
}

function weakerMolecule(answer: Extract<ActivityAnswer, { kind: "molecule" }>): ActivityAnswer {
  const [bond, ...bonds] = answer.bonds;
  const weaker = bond && bond.order > 1 ? [{ ...bond, order: bond.order - 1 }] : [];
  return { ...answer, bonds: [...weaker, ...bonds] };
}

function missedInteraction(answer: ActivityAnswer): ActivityAnswer | null {
  switch (answer.kind) {
    case "timeline":
      return {
        kind: "timeline",
        placements: answer.placements.map(({ id }, index) => ({
          id,
          year: answer.placements[(index + 1) % answer.placements.length]?.year ?? 1,
        })),
      };
    case "assignment": {
      const keys = Object.keys(answer.pairs);
      const values = Object.values(answer.pairs);
      const turned = [...values.slice(1), ...values.slice(0, 1)];

      return {
        kind: "assignment",
        pairs: Object.fromEntries(keys.map((key, index) => [key, turned[index] ?? ""])),
      };
    }
    case "curveShift":
      return { ...answer, direction: answer.direction === "left" ? "right" : "left" };
    case "grid": {
      const [first, ...rest] = answer.cells;
      const other = answer.cells.find((cell) => cell !== first);
      return other ? { cells: [other, ...rest], kind: "grid" } : null;
    }
    case "links":
      return { kind: "links", links: answer.links.slice(1) };
    case "notes":
      return { kind: "notes", notes: answer.notes.slice(1) };
    case "numeric":
      return { kind: "numeric", value: answer.value * 3 + 1 };
    case "order":
      return { ids: [...answer.ids.slice(1), ...answer.ids.slice(0, 1)], kind: "order" };
    case "output":
      return { kind: "revealed" };
    case "pattern":
      return { kind: "pattern", pattern: "1" };
    case "rhythm":
      return { kind: "rhythm", tapTimesMs: answer.tapTimesMs.slice(1) };
    case "rows":
      return { ...answer, rows: answer.rows.slice(1) };
    case "selection":
      return { ids: answer.ids.slice(1), kind: "selection" };
    case "molecule":
      return weakerMolecule(answer);
    case "choice":
    case "revealed":
      return null;
    default:
      return null;
  }
}

/** A template whose answer is one pick has no part to drop: its miss is another pick. */
function missedPick(content: ActivityStepContent): ActivityAnswer | null {
  if (content.template === "dialogueSimulator") {
    const other = content.fields.replies.find((reply) => !reply.isBest);
    return other ? { ids: [other.id], kind: "selection" } : null;
  }

  if (content.template === "slots") {
    const right = activityAnswer(content);

    const ids = content.fields.slots.map(
      (slot) =>
        slot.cards.find((card) => !card.accepted)?.id ??
        slot.cards.find((card) => right?.kind === "selection" && right.ids.includes(card.id))?.id ??
        "",
    );

    return { ids, kind: "selection" };
  }

  if (content.template === "codeTracer") {
    const right = activityAnswer(content);
    const taken = right?.kind === "assignment" ? right.pairs["0"] : null;
    const other = content.fields.pauses[0]?.options.find((option) => option.id !== taken);

    return right?.kind === "assignment" && other
      ? { kind: "assignment", pairs: { ...right.pairs, "0": other.id } }
      : null;
  }

  return null;
}

/** An activity's answer that the check marks wrong, as the preview's miss and the native apps' board sweeps hold it. */
export function missedActivity(content: ActivityStepContent): ActivityAnswer | null {
  if (content.check.kind === "choice") {
    const wrong = content.check.options.find((option) => !option.isCorrect);
    return wrong ? { kind: "choice", optionId: wrong.id } : null;
  }

  const pick = missedPick(content);

  if (pick) {
    return pick;
  }

  const right = activityAnswer(content);
  return right ? missedInteraction(right) : null;
}
