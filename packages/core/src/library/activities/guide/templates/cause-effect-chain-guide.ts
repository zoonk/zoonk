import { type ActivityContentFor } from "../../activity-templates";
import { type GuidePartState } from "../guide-contract";
import { type GuideBuilder, finish, offer, pick, row, rows, tool } from "../guide-turns";

type Fields = ActivityContentFor<"causeEffectChain">["fields"];
type Node = Fields["nodes"][number];

/** Everything one event led to, near or far. */
function effectsOf({ links }: Fields, id: string): Set<string> {
  const direct = links.filter((link) => link.from === id).map((link) => link.to);
  return new Set(direct.flatMap((to) => [to, ...effectsOf({ links, nodes: [] }, to)]));
}

function draw(node: Node | undefined, state: GuidePartState, isShown = true) {
  return row(node?.id ?? "effect", isShown ? (node?.label ?? null) : null, state, {
    note: isShown && node?.year !== undefined ? String(node.year) : null,
  });
}

export const causeEffectChainGuide: GuideBuilder<"causeEffectChain"> = ({
  content,
  order,
  words,
}) => {
  const { fields } = content;
  const { links, nodes } = fields;
  const place = (id: string) => nodes.findIndex((node) => node.id === id);

  const [example, ...asked] = links.toSorted(
    (first, second) => place(first.from) - place(second.from),
  );

  const named = (id: string | undefined) => nodes.find((node) => node.id === id);

  return {
    opening: [
      rows("arrow", [draw(named(example?.from), "plain"), draw(named(example?.to), "done")]),
    ],
    turns: [
      ...asked.flatMap((link) => {
        const cause = named(link.from);
        const effect = named(link.to);
        const effects = effectsOf(fields, link.from);
        const others = nodes.filter((node) => node !== cause && !effects.has(node.id));

        if (!cause || !effect || others.length === 0) {
          return [];
        }

        return [
          {
            ask: words.ledTo,
            id: `link:${link.from}:${link.to}`,
            move: pick(
              offer(effect, others, { order }).map((node) =>
                node === effect
                  ? {
                      id: node.id,
                      isCorrect: true,
                      line: link.why,
                      scene: [rows("arrow", [draw(cause, "plain"), draw(effect, "done")])],
                      text: node.label,
                    }
                  : {
                      id: node.id,
                      line: effectsOf(fields, node.id).has(cause.id) ? words.cameBefore : null,
                      text: node.label,
                    },
              ),
            ),
            scene: [rows("arrow", [draw(cause, "plain"), draw(effect, "now", false)])],
            tell: null,
          },
        ];
      }),
      finish(content, [tool({ explores: true })]),
    ],
  };
};
