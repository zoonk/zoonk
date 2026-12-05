import { parseMolecularFormula } from "@zoonk/core/library/activities/templates/_utils/chemistry";
import { type ActivityCheckedProps } from "../activity-renderer";
import { MoleculeExample } from "./molecule-example";

/** One way to build the molecule, for a canvas that keeps the learner's own build on it. */
export function MoleculeBuilderExplain({ content }: ActivityCheckedProps<"moleculeBuilder">) {
  return <MoleculeExample target={parseMolecularFormula(content.fields.formula) ?? {}} />;
}
