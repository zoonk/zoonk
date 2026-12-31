import { StateMark } from "@/components/state-mark";
import Image from "next/image";
import { CheckAgainButton } from "./check-again-button";
import { type MediaItem, type ReviewPictures } from "./content-fix-media-item";
import { type FieldChange, SIDES, type Side } from "./content-fix-values";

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

/** A lesson's cover shows an icon that's already drawn, or its drawing's picture without one. */
export function CoverPictures({
  fields,
  pictures,
}: {
  fields: readonly FieldChange[];
  pictures: ReviewPictures;
}) {
  const change = fields.find(({ field }) => field === "iconId");

  if (!change) {
    return null;
  }

  const urlOf = (id: unknown) => (typeof id === "string" ? pictures.get(id)?.url : undefined);
  const [before, after] = [urlOf(change.before), urlOf(change.after)];

  return (
    <div className="flex flex-col gap-2 py-3">
      <span className="text-xs font-medium">Cover picture</span>
      <div className="flex flex-wrap gap-x-12 gap-y-4 text-sm">
        <IconSide side="before">{before ? <IconPicture url={before} /> : "None"}</IconSide>
        <IconSide side="after">{after ? <IconPicture url={after} /> : "None"}</IconSide>
      </div>
    </div>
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
