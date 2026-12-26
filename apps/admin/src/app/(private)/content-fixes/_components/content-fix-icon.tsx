import { StateMark } from "@/components/state-mark";
import Image from "next/image";
import { CheckAgainButton } from "./check-again-button";
import { type MediaItem } from "./content-fix-media-item";
import { SIDES, type Side } from "./content-fix-values";

const ICON_SIZE = 96;

function IconSide({ children, side }: React.PropsWithChildren<{ side: Side }>) {
  return (
    <div className="flex flex-col items-start gap-2">
      <span className="text-muted-foreground text-xs">{SIDES[side].label}</span>
      {children}
    </div>
  );
}

export function IconPicture({ url }: { url: string }) {
  return (
    <Image alt="" className="size-24" height={ICON_SIZE} src={url} unoptimized width={ICON_SIZE} />
  );
}

function NewDrawing({ item }: { item?: MediaItem }) {
  const result = item?.result ?? null;

  if (result === null) {
    return (
      <>
        <StateMark state="running">Drawing it again</StateMark>
        <CheckAgainButton />
      </>
    );
  }

  return result !== "failed" && result.kind === "icon" ? (
    <IconPicture url={result.url} />
  ) : (
    <StateMark state="failed">Couldn&apos;t draw it again</StateMark>
  );
}

export function IconDrawings({
  after,
  before,
  item,
}: {
  /** The old drawing an undo puts back; without one, `item` is drawn for the approver to see. */
  after?: { url: string };
  before: { url: string };
  item?: MediaItem;
}) {
  return (
    <div className="flex flex-wrap gap-x-12 gap-y-4 py-3 text-sm">
      <IconSide side="before">
        <IconPicture url={before.url} />
      </IconSide>
      <IconSide side="after">
        {after ? <IconPicture url={after.url} /> : <NewDrawing item={item} />}
      </IconSide>
    </div>
  );
}
