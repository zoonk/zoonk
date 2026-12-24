import { type SceneFields } from "../../scene-contract";
import { sceneLabels, sceneView } from "../../templates/scene";
import { effects, same } from "../../templates/scene-evidence";
import { type GuideBuilder, finish, pick, tool } from "../guide-turns";

type Round = SceneFields["rounds"][number];

const MAX_ANSWERS = 4;

function litThings(fields: SceneFields, { start, variants }: Round): number[] {
  const [variant] = variants;
  const row = variant?.rows.find((item) => item.positions === start);
  return variant && row ? effects(fields, variant, row) : [];
}

/** Every mix of things that could light up: none, each one, and so on up to all of them. */
function mixes(count: number): number[][] {
  return Array.from({ length: 2 ** count }, (_, mask) =>
    Array.from({ length: count }, (__, index) => index).filter(
      (index) => Math.floor(mask / 2 ** index) % 2 === 1,
    ),
  );
}

/** What lights up, one arrangement at a time. Looking for a cause is an experiment, so it's played whole. */
export const sceneGuide: GuideBuilder<"scene"> = ({ content, language, order }) => {
  const { fields, prompt } = content;
  const { rounds, things, timing } = fields;

  if (timing !== "predict") {
    return { turns: [] };
  }

  const labels = sceneLabels(language);
  const list = new Intl.ListFormat(language);

  const nameOf = (lit: readonly number[]) =>
    lit.length === 0
      ? (labels[0] ?? "")
      : list.format(lit.map((index) => things[index]?.name ?? ""));

  const draw = (shown: readonly Round[], isDark: boolean) =>
    tool({ fields: sceneView({ ...fields, rounds: [...shown] }, labels, isDark) });

  return {
    turns: [
      ...rounds.map((round, index) => {
        const right = litThings(fields, round);
        const others = mixes(things.length).filter((mix) => !same(mix, right));
        const offered = [right, ...order(others, `mixes:${index}`).slice(0, MAX_ANSWERS - 1)];

        return {
          ask: prompt,
          id: `round:${index}`,
          move: pick(
            offered
              .toSorted(
                (first, second) =>
                  first.length - second.length || Number(first[0]) - Number(second[0]),
              )
              .map((mix) => ({
                id: mix.join("") || "none",
                isCorrect: mix === right,
                scene: mix === right ? [draw([round], false)] : null,
                text: nameOf(mix),
              })),
          ),
          scene: [draw([round], true)],
          tell: null,
        };
      }),
      finish(content, [draw(rounds, false)]),
    ],
  };
};
