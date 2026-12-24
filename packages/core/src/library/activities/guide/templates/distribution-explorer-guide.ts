import { distributionDomain, handleStep } from "../../distribution-controls";
import { type GuideTurn } from "../guide-contract";
import { type GuideBuilder, finish, freeTool, inputs, tool } from "../guide-turns";

const at = (from: number, to: number) => [tool({ answer: inputs({ from, to }) })];

export const distributionExplorerGuide: GuideBuilder<"distributionExplorer"> = ({
  content,
  format,
  words,
}) => {
  const { fields } = content;
  const { handles, target, unit } = fields;
  const step = handleStep({ ...fields, domain: distributionDomain(fields) });

  const move = (name: "from" | "to", scene: GuideTurn["scene"]): GuideTurn[] =>
    handles[name] === target[name]
      ? []
      : [
          {
            ask: words.moveTo(format(handles[name]), format(target[name], unit)),
            id: `handle:${name}`,
            move: {
              answer: target[name],
              control: name,
              kind: "set",
              line: null,
              right: { from: target[name] - step / 2, to: target[name] + step / 2 },
            },
            scene,
            tell: null,
          },
        ];

  return {
    opening: at(handles.from, handles.to),
    turns: [
      ...move("from", at(handles.from, handles.to)),
      ...move("to", at(target.from, handles.to)),
      finish(content, at(target.from, target.to)),
      freeTool(words.free),
    ],
  };
};
