import { type MoleculeBuild, parseMolecularFormula } from "../../templates/_utils/chemistry";
import { findMoleculeStructure } from "../../templates/_utils/molecule-structure";
import { type GuideTurn } from "../guide-contract";
import { type GuideBuilder, finish, freeTool, pick, tool } from "../guide-turns";

type Atom = MoleculeBuild["atoms"][number];
type Joined = { atom: Atom; order: number; to: string };

/** One, two and three bonds, as chemists write them. */
const BONDS = ["–", "=", "≡"];

function written(formula: string): string {
  return formula.replaceAll(/\d/gu, (digit) => "₀₁₂₃₄₅₆₇₈₉".charAt(Number(digit)));
}

/** Each atom after the first, with the bond that joins it to what's already drawn. */
function growOrder({ atoms, bonds }: MoleculeBuild): Joined[] {
  const [first] = atoms;
  const placed = new Set(first ? [first.id] : []);
  const joined: Joined[] = [];

  while (placed.size < atoms.length) {
    const next = bonds.find(({ from, to }) => placed.has(from) !== placed.has(to));

    if (!next) {
      break;
    }

    const [to, id] = placed.has(next.from) ? [next.from, next.to] : [next.to, next.from];
    const atom = atoms.find((item) => item.id === id);

    if (!atom) {
      break;
    }

    placed.add(id);
    joined.push({ atom, order: next.order, to });
  }

  return joined;
}

export const moleculeBuilderGuide: GuideBuilder<"moleculeBuilder"> = ({ content, words }) => {
  const { elements, formula } = content.fields;
  const counts = parseMolecularFormula(formula);
  const built = counts && findMoleculeStructure(counts);

  if (!built) {
    return { turns: [] };
  }

  const joined = growOrder(built);
  const hasManyBonds = built.bonds.some(({ order }) => order > 1);

  /** The first `count` atoms joined, and one more beside them that isn't yet. */
  const draw = (count: number, loose?: Atom) => {
    const shown = new Set([
      built.atoms[0]?.id,
      ...joined.slice(0, count).map(({ atom }) => atom.id),
    ]);

    return [
      tool({
        answer: {
          atoms: built.atoms.filter((atom) => shown.has(atom.id) || atom === loose),
          bonds: built.bonds.filter(({ from, to }) => shown.has(from) && shown.has(to)),
          kind: "molecule",
        },
      }),
    ];
  };

  // The same atom joined the same way is asked once, and the rest follow it.
  const asked = joined.filter(
    (step, index) =>
      !joined
        .slice(0, index)
        .some(
          (earlier) => earlier.atom.element === step.atom.element && earlier.order === step.order,
        ),
  );

  const turns = asked.flatMap((step): GuideTurn[] => {
    const index = joined.indexOf(step);

    const upTo = joined.findIndex((later, place) => place > index && asked.includes(later));

    const after = draw(upTo === -1 ? joined.length : upTo);
    const beside = draw(index, step.atom);
    const joinedHere = hasManyBonds ? beside : after;
    const partner = built.atoms.find(({ id }) => id === step.to)?.element ?? "";

    const whichAtom: GuideTurn = {
      ask: words.whichAtom,
      id: `atom:${step.atom.id}`,
      move: pick(
        elements.map((element) => ({
          id: element,
          isCorrect: element === step.atom.element,
          scene: element === step.atom.element ? joinedHere : null,
          text: element,
        })),
      ),
      scene: draw(index),
      tell: written(formula),
    };

    const howManyLines: GuideTurn = {
      ask: words.howManyLines,
      id: `bond:${step.atom.id}`,
      move: pick(
        BONDS.map((bond, place) => ({
          id: bond,
          isCorrect: place + 1 === step.order,
          scene: place + 1 === step.order ? after : null,
          text: `${partner}${bond}${step.atom.element}`,
        })),
      ),
      scene: beside,
      tell: written(formula),
    };

    return [...(elements.length > 1 ? [whichAtom] : []), ...(hasManyBonds ? [howManyLines] : [])];
  });

  return {
    opening: draw(0),
    turns: [...turns, finish(content, draw(joined.length)), freeTool(words.free, [tool()])],
  };
};
