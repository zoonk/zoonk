import { getActivityRoundedAnswer } from "@zoonk/core/library/activities/activity-answers";
import { type ActivityStepContent } from "@zoonk/core/library/activities/activity-templates";
import { type GuideBlock } from "@zoonk/core/library/activities/guide/guide-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { AskedPlacesContext } from "../activities/_utils/asked-places";
import { AmountsBlock } from "./blocks/amounts-block";
import { CodeBlock } from "./blocks/code-block";
import { FactsBlock } from "./blocks/facts-block";
import { NO_TAPS, type Tappable } from "./blocks/guide-block";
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

function Block({
  block,
  later,
  picture,
  ...tool
}: SceneProps & { block: GuideBlock; later: readonly GuideBlock[] }) {
  switch (block.kind) {
    case "amounts":
      return <AmountsBlock block={block} />;
    case "code":
      return <CodeBlock block={block} later={later.filter((next) => next.kind === "code")} />;
    case "facts":
      return <FactsBlock block={block} />;
    case "passage":
      return <PassageBlock block={block} taps={tool.taps} />;
    case "picture":
      return picture;
    case "rows":
      return (
        <RowsBlock
          block={block}
          later={later.filter((next) => next.kind === "rows")}
          taps={tool.taps}
        />
      );
    case "screen":
      return <ScreenBlock block={block} />;
    case "table":
      return (
        <TableBlock
          block={block}
          later={later.filter((next) => next.kind === "table")}
          taps={tool.taps}
        />
      );
    case "tool":
      return (
        <AskedPlacesContext value={getActivityRoundedAnswer(tool.content)?.places ?? null}>
          <ToolBlock {...tool} block={block} />
        </AskedPlacesContext>
      );
    default:
      return block satisfies never;
  }
}

/** A canvas keeps its own size, and two copies of a picture or a sound would load twice. */
function canStandIn({ kind }: GuideBlock) {
  return kind !== "tool" && kind !== "picture";
}

/**
 * One place in the drawing, as tall as the tallest thing a press can put there, so the answers under
 * it hold still.
 */
function Place({
  block,
  later,
  ...props
}: SceneProps & { block: GuideBlock; later: readonly GuideBlock[] }) {
  const drawn = JSON.stringify(block);
  const others = later.filter((next) => canStandIn(next) && JSON.stringify(next) !== drawn);

  return (
    <div className="grid w-full grid-cols-1 *:col-start-1 *:row-start-1">
      <div className="flex min-w-0 flex-col items-center">
        <Block {...props} block={block} later={later} />
      </div>
      {others.map((next, index) => (
        <div
          aria-hidden="true"
          className="pointer-events-none invisible min-w-0"
          data-later=""
          inert
          // oxlint-disable-next-line react/no-array-index-key -- What a turn can draw keeps its order.
          key={index}
        >
          <Block {...props} block={next} later={later} taps={NO_TAPS} />
        </div>
      ))}
    </div>
  );
}

const NOTHING_LATER: readonly GuideBlock[][] = [];

export function GuideScene({
  className,
  later = NOTHING_LATER,
  scene,
  ...props
}: SceneProps & {
  className?: string;
  /** Every scene a press can lead to, when this one keeps their room. */
  later?: readonly (readonly GuideBlock[])[];
  scene: readonly GuideBlock[];
}) {
  if (scene.length === 0) {
    return null;
  }

  return (
    <div
      className={cn("flex w-full flex-col items-center gap-3", className)}
      data-slot="guide-scene"
    >
      {scene.map((block, index) => (
        <Place
          {...props}
          block={block}
          // oxlint-disable-next-line react/no-array-index-key -- A turn's drawings keep their places while it's played.
          key={`${block.kind}-${index}`}
          later={later.flatMap((next) => next[index] ?? [])}
        />
      ))}
    </div>
  );
}
