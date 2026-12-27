import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";
import {
  explanationSchema,
  idSchema,
  optionTextSchema,
  uniqueIdsSchema,
} from "../../steps/contract/content-schemas";
import { aimForItems } from "../activity-schemas";
import { defineActivityTemplate } from "../define-activity-template";
import { DEFAULT_PROCESS_ICON, processIconNames } from "../process-icons";
import { countBonds, isKnownElement, parseMolecularFormula } from "./_utils/chemistry";
import { isBuildableMolecule } from "./_utils/molecule-structure";
import { duplicateIssues, issue } from "./_utils/template-helpers";

const STEPS_TARGET = 7;
const ELEMENTS_TARGET = 6;
const FORMULA_TARGET = 24;

const MAX_MOLECULE_ATOMS = 12;

const processStepSchema = z
  .object({
    /** The player draws only these, so a made-up name shows the default instead of dropping the steps. */
    // oxlint-disable-next-line unicorn/prefer-top-level-await, zoonk/no-silent-catch -- Zod's catch, not a promise's.
    icon: z.enum(processIconNames).catch(DEFAULT_PROCESS_ICON).optional(),
    id: idSchema,
    text: optionTextSchema,
    why: explanationSchema.optional(),
  })
  .strict();

export const processOrderTemplate = defineActivityTemplate({
  checks: ["interaction"],
  description:
    "Assemble a sequence from shuffled parts. Arrange workflow stages to show progression or rebuild a process from dependent steps. Give each piece a concrete situation. When stage names would give away the order, keep them for the feedback and put only the evidence on the pieces. Ask for the direction in the prompt. Only one order may work. Steps are written in their true order; the player shuffles them. Fills: the steps, an icon for each from the allowed Lucide names and why each step comes after the previous one.",
  expected: (fields) => ({ ids: fields.steps.map((step) => step.id), kind: "order" }),
  fields: z
    .object({
      steps: uniqueIdsSchema(processStepSchema, { min: 3 }).describe(aimForItems(STEPS_TARGET)),
    })
    .strict(),
  id: "processOrder",
  needsData: false,
  presentation: {
    exercise:
      "Shuffled steps. The learner taps what comes next. One tapped too early shows its why, so each why says what has to be there first.",
    result: "Correct sequence and comparison with submitted order.",
  },
  verify: (fields) =>
    fields.steps
      .slice(1)
      .filter((step) => !step.why)
      .map((step) =>
        issue("inconsistentFields", "fields.steps", `Step "${step.id}" needs a why for its place`),
      ),
});

const moleculeFields = z
  .object({
    elements: z
      .array(z.string().regex(/^[A-Z][a-z]?$/u))
      .min(1)
      .describe(aimForItems(ELEMENTS_TARGET)),
    formula: aimForCharacters(z.string().min(1), FORMULA_TARGET),
  })
  .strict();

function atomCount(counts: Readonly<Record<string, number>>): number {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}

function moleculeIssues(fields: z.output<typeof moleculeFields>) {
  const counts = parseMolecularFormula(fields.formula);

  if (!counts) {
    return [issue("inconsistentFields", "fields.formula", "The formula can't be read")];
  }

  if (atomCount(counts) > MAX_MOLECULE_ATOMS) {
    return [
      issue(
        "inconsistentFields",
        "fields.formula",
        `Pick a molecule with at most ${MAX_MOLECULE_ATOMS} atoms, so it can be built on a phone`,
      ),
    ];
  }

  return [
    ...duplicateIssues(fields.elements, "fields.elements", "Element"),
    ...fields.elements
      .filter((element) => !isKnownElement(element))
      .map((element) =>
        issue("inconsistentFields", "fields.elements", `Unknown element "${element}"`),
      ),
    ...Object.keys(counts)
      .filter((element) => !fields.elements.includes(element))
      .map((element) =>
        issue("inconsistentFields", "fields.elements", `"${element}" isn't offered`),
      ),
    ...(isBuildableMolecule(counts)
      ? []
      : [
          issue(
            "inconsistentFields",
            "fields.formula",
            "The formula can't be built with every bond filled and at most triple bonds",
          ),
        ]),
  ];
}

export const moleculeBuilderTemplate = defineActivityTemplate({
  checks: ["interaction", "choice", "numeric"],
  description:
    "Connect atoms until every bond is filled, like carbon dioxide. Code knows how many bonds each element makes (B, Br, C, Cl, F, H, I, N, O, P, S, Si) and accepts any complete structure with the formula's atoms. Keep it to 12 atoms or fewer. The computed number is the bond count (a double bond counts twice). Fills: the target formula, the elements offered (an extra one makes the learner think) and the check question.",
  expected: (fields) => {
    const elements = parseMolecularFormula(fields.formula);
    return elements ? { elements, kind: "molecule" } : null;
  },
  fields: moleculeFields,
  id: "moleculeBuilder",
  needsData: false,
  presentation: {
    exercise: "Formula and loose atoms to bond.",
    result: "Bond completion and result.",
  },
  value: (fields) => {
    const counts = parseMolecularFormula(fields.formula);
    return counts ? countBonds(counts) : null;
  },
  verify: (fields) => moleculeIssues(fields),
});
