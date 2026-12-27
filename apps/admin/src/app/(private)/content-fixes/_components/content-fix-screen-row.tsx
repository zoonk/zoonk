import { textOf } from "@/components/content-words";
import { ScreenWords, screenKindLabel } from "@/components/screen-words";
import { StateMark } from "@/components/state-mark";
import { formatCount } from "@/lib/format";
import { drawingOfScreens } from "@zoonk/core/library/drawings/drawing-of-screens";
import { cn } from "@zoonk/ui/lib/utils";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { isJsonObject } from "@zoonk/utils/json";
import { DrawnScreen } from "./content-fix-drawn-screen";
import { type readMapIdeas } from "./content-fix-map";
import { IdeaLine, ScreenQuoteLines, marksLinkOf } from "./content-fix-marks";
import { type MediaItem, type ReviewPictures, ScreenAttachments } from "./content-fix-media-item";
import { readDrawnScreen } from "./drawn-review";
import {
  type ReviewDrawings,
  type ScreenRow,
  type ScreenSnapshot,
  type SnapshotScreen,
  type StoredScreens,
  changedLabel,
} from "./screen-list";

export type ScreenMedia = ReadonlyMap<string, MediaItem>;

export type ScreenContext = {
  change: StoredScreens;
  drawings: ReviewDrawings;
  ideas: ReturnType<typeof readMapIdeas>;
  lang?: string;
  media: ScreenMedia;
  pictures: ReviewPictures;
};

type ChangedRow = Extract<ScreenRow, { status: "changed" }>;

export const NUMBER_CLASS = "text-muted-foreground font-mono text-xs leading-5 tabular-nums";
export const ROW_CLASS = "grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-2";

function vocabularyOf(snapshot: ScreenSnapshot, screen: SnapshotScreen) {
  const word = snapshot.words.find(({ id }) => id === screen.wordId);
  const sentence = snapshot.sentences.find(({ id }) => id === screen.sentenceId);

  return {
    sentence: sentence?.sentence,
    translation: word?.translation ?? sentence?.translation,
    word: word?.word,
  };
}

export function screenHeadline({
  ideas,
  screen,
  snapshot,
}: {
  ideas: number;
  screen: SnapshotScreen;
  snapshot: ScreenSnapshot;
}): string {
  const { sentence, translation, word } = vocabularyOf(snapshot, screen);
  const content = isJsonObject(screen.content) ? screen.content : {};

  if (word) {
    return screen.kind === "translation" && translation
      ? `${translation} → ${word}`
      : [word, translation].filter(Boolean).join(FACT_SEPARATOR);
  }

  if (screen.kind === "summary" && ideas > 0) {
    return formatCount(ideas, "idea");
  }

  return (
    sentence ??
    textOf(content.title) ??
    textOf(content.symbol) ??
    textOf(content.question) ??
    textOf(content.text) ??
    textOf(content.problem) ??
    textOf(content.statement) ??
    textOf(content.prompt) ??
    textOf(content.template)?.replaceAll("[BLANK]", "____") ??
    textOf(content.mission) ??
    ""
  );
}

function ScreenBody({
  className = "max-w-prose",
  context,
  proposed,
  quotes,
  screen,
  snapshot,
}: {
  className?: string;
  context: ScreenContext;
  proposed?: boolean;
  quotes?: boolean;
  screen: SnapshotScreen;
  snapshot: ScreenSnapshot;
}) {
  const drawingId = drawingOfScreens(snapshot.screens);
  const drawn = drawingId === null ? null : readDrawnScreen(screen);

  return (
    <div className={cn("flex flex-col gap-3 text-sm leading-6", className)}>
      {drawn ? (
        <DrawnScreen
          drawing={context.drawings.get(drawingId ?? "")}
          lang={context.lang}
          screen={drawn}
        />
      ) : (
        <ScreenWords
          content={screen.content}
          kind={screen.kind}
          lang={context.lang}
          {...vocabularyOf(snapshot, screen)}
        />
      )}
      <ScreenAttachments context={context} proposed={proposed} screen={screen} />
      {quotes && <ScreenQuoteLines context={context} proposed={proposed} screen={screen} />}
    </div>
  );
}

function RowHeader({
  screen,
  status,
  tone,
}: {
  screen: SnapshotScreen;
  status: string;
  tone: "added" | "plain" | "removed";
}) {
  return (
    <span className="text-muted-foreground text-xs leading-5 font-medium">
      {screenKindLabel(screen)}
      {FACT_SEPARATOR}
      <span
        className={cn(
          "font-medium",
          tone === "added" && "text-success-text",
          tone === "removed" && "text-destructive-text",
          tone === "plain" && "text-foreground",
        )}
      >
        {status}
      </span>
    </span>
  );
}

function ScreenComparison({ context, row }: { context: ScreenContext; row: ChangedRow }) {
  const { after, before } = context.change;

  const sides = [
    { label: "Before", quotes: row.quotes, screen: row.before, snapshot: before },
    { label: "After", proposed: true, quotes: row.quotes, screen: row.screen, snapshot: after },
  ];

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {sides.map(({ label, ...body }) => (
        <div className="flex min-w-0 flex-col gap-1" key={label}>
          <span className="text-muted-foreground text-xs">{label}</span>
          <ScreenBody className="flex-1 rounded-lg border px-3 py-2" context={context} {...body} />
        </div>
      ))}
    </div>
  );
}

function RowFrame({
  children,
  position,
  screen,
  status,
  tone,
}: {
  children: React.ReactNode;
  position: number | null;
  screen: SnapshotScreen;
  status: string;
  tone: "added" | "plain" | "removed";
}) {
  return (
    <li className={cn(ROW_CLASS, "py-4")}>
      <span className={NUMBER_CLASS}>{position}</span>
      <div className="flex min-w-0 flex-col gap-2">
        <RowHeader screen={screen} status={status} tone={tone} />
        {children}
      </div>
    </li>
  );
}

export function ShownRow({
  context,
  row,
}: {
  context: ScreenContext;
  row: Exclude<ScreenRow, { status: "unchanged" }>;
}) {
  const { after, before } = context.change;

  switch (row.status) {
    case "new":
      return (
        <RowFrame position={row.position} screen={row.screen} status="New" tone="added">
          <ScreenBody
            context={context}
            proposed
            quotes={Boolean(marksLinkOf(context, row.screen))}
            screen={row.screen}
            snapshot={after}
          />
          <IdeaLine context={context} screen={row.screen} />
        </RowFrame>
      );
    case "removed":
      return (
        <RowFrame
          position={null}
          screen={row.screen}
          status={`Removed, was ${String(row.was)}`}
          tone="removed"
        >
          <ScreenBody
            className="text-muted-foreground max-w-prose"
            context={context}
            screen={row.screen}
            snapshot={before}
          />
        </RowFrame>
      );
    case "moved":
      return (
        <RowFrame
          position={row.position}
          screen={row.screen}
          status={`Moved, was ${String(row.was)}`}
          tone="plain"
        >
          <p className="max-w-prose text-sm leading-6">
            {screenHeadline({ ideas: context.ideas.length, screen: row.screen, snapshot: after })}
          </p>
        </RowFrame>
      );
    case "changed":
      return (
        <RowFrame
          position={row.position}
          screen={row.screen}
          status={changedLabel(row)}
          tone="plain"
        >
          {row.answerKey && (
            <StateMark className="text-xs" state="answerKey" tone="attention">
              Changes the right answer
            </StateMark>
          )}
          <ScreenComparison context={context} row={row} />
          <IdeaLine context={context} screen={row.screen} />
        </RowFrame>
      );
    default:
      return row satisfies never;
  }
}
