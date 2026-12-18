import { readFileSync } from "node:fs";
import { SIMULATION_TEMPLATE } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { isJsonObject, parseJsonOrNull } from "@zoonk/utils/json";
import { z } from "zod";
import {
  type SimulationContent,
  simulationContentSchema,
  situationSchema,
} from "../steps/contract/simulation-content";
import { validateSituation } from "./situation-validate";

type SimulationScreen = SimulationContent["screen"];

type WrittenSimulation =
  | { content: SimulationContent; ok: true }
  | { ok: false; problems: string[] };

const GOLDEN_EXAMPLE = readFileSync(new URL("golden/parcelamento.json", import.meta.url), "utf8");

const DRAWING_EXAMPLE = JSON.stringify(
  situationSchema.parse(
    parseJsonOrNull(readFileSync(new URL("golden/atomic-light.json", import.meta.url), "utf8")),
  ).view,
);

/**
 * A situation's screen as the writer leaves it: the situation alone plays its run; a way back or a
 * twist reopens the same situation on that screen.
 */
export function readWrittenSimulation(text: string): WrittenSimulation {
  const value = parseJsonOrNull(text);

  if (!isJsonObject(value)) {
    return { ok: false, problems: ["The situation isn't a JSON object."] };
  }

  const content = "screen" in value ? value : { screen: { kind: "run" }, situation: value };
  const parsed = simulationContentSchema.safeParse(content);

  if (!parsed.success) {
    return {
      ok: false,
      problems: parsed.error.issues.map((issue) =>
        issue.path.length > 0 ? `${issue.path.join(".")}: ${issue.message}` : issue.message,
      ),
    };
  }

  const issues = validateSituation(parsed.data.situation);

  return issues.length > 0
    ? { ok: false, problems: issues.map((issue) => `${issue.code}: ${issue.message}`) }
    : { content: parsed.data, ok: true };
}

export function reopenSimulation(text: string, screen: SimulationScreen): string | null {
  const value = parseJsonOrNull(text);

  if (!isJsonObject(value)) {
    return null;
  }

  const situation = "screen" in value ? value.situation : value;
  return JSON.stringify({ screen, situation });
}

/**
 * The rule slot a lesson's rule screen fills: the situation's only one. Read before its proofs, so
 * a rule screen says a slot is missing only when it is; the decision reports why it fails.
 */
export function readRuleSlot(text: string): string | null {
  const value = parseJsonOrNull(text);
  const situation = isJsonObject(value) && "screen" in value ? value.situation : value;
  return situationSchema.safeParse(situation).data?.ruleSlots[0]?.id ?? null;
}

/** The twist a lesson's graded check plays: the situation's first. */
export function readFirstTwist(text: string): string | null {
  const read = readWrittenSimulation(text);
  return read.ok ? (read.content.situation.twists[0]?.id ?? null) : null;
}

export function describeSimulationTemplate() {
  const schema = z.toJSONSchema(situationSchema, { io: "input", unrepresentable: "any" });

  return {
    description: [
      "A situation over turns, as a JSON object of this schema: the learner picks a move at each beat (and sets its inputs), and code runs every move's operations on the quantities turn by turn until an outcome holds. Amounts are expressions over quantity, fact and input ids; money is in whole minor units (cents). The tempting path is the move people really make and reaches the `bite` outcome; the sound path avoids it, and flipping only the moves tagged on the tempting path flips the outcome. Every outcome is reachable, on the case's facts or a twist's, every move's change is said in words, and the twists replay the situation on new facts for the lesson's graded check, so a run a twist changes ends in an outcome whose words fit it. Keep it small: few turns, two or three moves per beat, stepped inputs, since code tries every combination and refuses more than 20,000.",
      "`view` is what the learner watches. Where the subject is something to see (light, motion, space, shapes, a body, a circuit), it's a `drawing`: the thing the moves change, drawn in 320 × 200 (x to the right, y down) with `line`, `rectangle`, `ellipse` and `text` whose numbers are expressions over quantity and fact ids, so each screen draws the state it shows and the consequence is the drawing changing. A colored light is an item with its `wavelength` in nm and `when` on the quantity's value; a vector, force or flow is a `line` with `arrow: true`; a level or an amount is a length or a position, so a mismatch shows. Code draws every state a run can reach, a twist's facts included, and refuses a mark that leaves the frame or a drawing that looks the same at the bite and the sound end. Money over turns is a `ledger`; `conversation` only where nothing can be drawn. `world.title` names the world the chapter's situations carry into: the same title shares it, so give a new world its own title.",
      `A complete example, from another lesson: ${GOLDEN_EXAMPLE}`,
      `A \`drawing\` view from a lesson on light, over its quantities photon, brightness, absorbed and side and its fact gap: ${DRAWING_EXAMPLE}`,
    ].join("\n\n"),
    id: SIMULATION_TEMPLATE,
    schema: JSON.stringify(schema),
  };
}
