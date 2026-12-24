import { type ActivityStepContent } from "@zoonk/core/library/activities/activity-templates";
import { type GuideBlock } from "@zoonk/core/library/activities/guide/guide-contract";
import { AmountsBlock } from "./blocks/amounts-block";
import { CodeBlock } from "./blocks/code-block";
import { FactsBlock } from "./blocks/facts-block";
import { type Tappable } from "./blocks/guide-block";
import { PassageBlock } from "./blocks/passage-block";
import { RowsBlock } from "./blocks/rows-block";
import { ScreenBlock } from "./blocks/screen-block";
import { TableBlock } from "./blocks/table-block";
import { type FreeWork, ToolBlock, type ToolControl } from "./blocks/tool-block";

type SceneProps = {
  content: ActivityStepContent;
  control: ToolControl | null;
  /** The learner's work, on the turn that is the whole tool. */
  free: FreeWork | null;
  labelId: string;
  /** The step's own picture, drawn where a block asks for it. */
  picture: React.ReactNode;
  taps: Tappable;
};

function Block({ block, picture, ...tool }: SceneProps & { block: GuideBlock }) {
  switch (block.kind) {
    case "amounts":
      return <AmountsBlock block={block} />;
    case "code":
      return <CodeBlock block={block} />;
    case "facts":
      return <FactsBlock block={block} />;
    case "passage":
      return <PassageBlock block={block} taps={tool.taps} />;
    case "picture":
      return picture;
    case "rows":
      return <RowsBlock block={block} taps={tool.taps} />;
    case "screen":
      return <ScreenBlock block={block} />;
    case "table":
      return <TableBlock block={block} taps={tool.taps} />;
    case "tool":
      return <ToolBlock {...tool} block={block} />;
    default:
      return block satisfies never;
  }
}

export function GuideScene({ scene, ...props }: SceneProps & { scene: readonly GuideBlock[] }) {
  if (scene.length === 0) {
    return null;
  }

  return (
    <div className="flex w-full flex-col items-center gap-3" data-slot="guide-scene">
      {scene.map((block, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- A turn's drawings keep their places while it's played.
        <Block key={`${block.kind}-${index}`} {...props} block={block} />
      ))}
    </div>
  );
}
