"use client";

import { publishPageAction } from "@/lib/dashboard/change-actions";
import { drawPieceAction } from "@/lib/dashboard/page-actions";
import { type BrandPageWords } from "@zoonk/core/brands/pages/get-brand-page";
import { MAX_BAR_LABEL, PAGE_LIMITS } from "@zoonk/core/brands/pages/page-limits";
import { TextField } from "@zoonk/editor/changes/text-field";
import { TheirChange } from "@zoonk/editor/changes/their-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { FormulaModelExplore } from "@zoonk/player/activities/formula-model/formula-model-explore";
import { Button } from "@zoonk/ui/components/button";
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from "@zoonk/ui/components/slider";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useId, useState } from "react";
import { useDraft } from "../use-draft";
import { usePublish } from "../use-publish";

type Piece = NonNullable<BrandPageWords["explorer"]>;
type Drawn = Awaited<ReturnType<typeof drawPieceAction>>;

const DRAW_AFTER_MS = 400;

function replaceAt<Entry>(list: readonly Entry[], position: number, entry: Entry): Entry[] {
  return list.map((current, index) => (index === position ? entry : current));
}

/** Lines have no ids and their words change as they're typed, so each keeps its place as its key. */
function listPositions(list: readonly unknown[]): number[] {
  return [...list.keys()];
}

/** The piece as a visitor gets it, drawn again a moment after each edit. */
function useDrawn(draft: Piece | null, saved: Drawn): Drawn {
  const [drawn, setDrawn] = useState<Drawn | null>(null);

  useEffect(() => {
    if (!draft) {
      return;
    }

    let isCurrent = true;

    const timer = setTimeout(async () => {
      const { data } = await safeAsync(() => drawPieceAction(draft));

      if (isCurrent && data) {
        setDrawn(data);
      }
    }, DRAW_AFTER_MS);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [draft]);

  return (draft && drawn) ?? saved;
}

function useMistakeWords() {
  const t = useExtracted();

  return {
    figure: t("Leave out prices, percentages and other numbers. They read as a promise."),
    other: t("Fill in every line."),
    repeat: t("Two lines say the same. Make each one different."),
    still: t("Make a bar grow or shrink more, so people see it change."),
  };
}

function LevelSlider({
  isLocked,
  label,
  level,
  onChange,
}: {
  isLocked: boolean;
  label: string;
  level: number;
  onChange: (level: number) => void;
}) {
  const id = useId();

  return (
    <div className="flex flex-col">
      <span className="text-muted-foreground text-sm" id={id}>
        {label}
      </span>
      <Slider
        aria-labelledby={id}
        disabled={isLocked}
        onValueChange={(value) => onChange(typeof value === "number" ? value : level)}
        value={level}
      >
        <SliderControl>
          <SliderTrack>
            <SliderIndicator />
          </SliderTrack>
          <SliderThumb aria-labelledby={id} />
        </SliderControl>
      </Slider>
    </div>
  );
}

function StopFields({
  isLocked,
  onChange,
  piece,
  stop,
}: {
  /** The slider isn't one of the browser's own controls, so a fieldset doesn't turn it off. */
  isLocked: boolean;
  onChange: (piece: Piece) => void;
  piece: Piece;
  stop: number;
}) {
  const t = useExtracted();
  const { bars, control, says } = piece;

  return (
    <fieldset className="flex flex-col gap-4 border-t pt-6">
      <TextField
        label={t("Choice {number}", { number: String(stop + 1) })}
        maxLength={PAGE_LIMITS.label}
        onChange={(name) =>
          onChange({
            ...piece,
            control: { ...control, stops: replaceAt(control.stops, stop, name) },
          })
        }
        value={control.stops[stop] ?? ""}
      />
      <TextField
        isLong
        label={t("What it says then")}
        maxLength={PAGE_LIMITS.line}
        onChange={(line) => onChange({ ...piece, says: replaceAt(says, stop, line) })}
        value={says[stop] ?? ""}
      />
      {listPositions(bars).map((position) => (
        <LevelSlider
          isLocked={isLocked}
          key={position}
          label={bars[position]?.label ?? ""}
          level={bars[position]?.levels[stop] ?? 0}
          onChange={(level) =>
            onChange({
              ...piece,
              bars: bars.map((bar, index) =>
                index === position ? { ...bar, levels: replaceAt(bar.levels, stop, level) } : bar,
              ),
            })
          }
        />
      ))}
    </fieldset>
  );
}

/** The thing visitors play with, live beside every word and bar that makes it. */
export function PieceForm({
  drawn: savedDrawing,
  language,
  piece: saved,
}: {
  drawn: Drawn;
  language: string;
  piece: Piece;
}) {
  const t = useExtracted();
  const titleId = useId();
  const router = useRouter();
  const mistakeWords = useMistakeWords();
  const { publish, publishing } = usePublish();

  const { edit, isTheirs, keep, set, takeTheirs, was, words } = useDraft({
    saved: { explorer: saved },
  });

  const piece = words.explorer;
  const drawn = useDrawn(piece === saved ? null : piece, savedDrawing);
  const { bars, control } = piece;
  const isChanged = Object.keys(set).length > 0;
  const change = (explorer: Piece) => edit({ explorer });

  return (
    <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section aria-labelledby={titleId} className="flex flex-col gap-4 lg:sticky lg:top-20">
        <h2 className="text-lg font-semibold tracking-tight text-balance" id={titleId}>
          {piece.title}
        </h2>
        {drawn.status === "drawn" ? (
          <FormulaModelExplore content={drawn.content} labelId={titleId} />
        ) : (
          <p className="bg-muted rounded-xl px-5 py-14 text-center text-sm text-balance">
            {mistakeWords["mistake" in drawn ? drawn.mistake : "other"]}
          </p>
        )}
      </section>
      <form
        className="flex min-w-0 flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();

          if (isChanged && drawn.status === "drawn" && !publishing) {
            publish({
              message: t("Your page is updated"),
              onPublished: keep,
              save: () => publishPageAction({ language, set, was }),
            });
          }
        }}
      >
        {isTheirs("explorer") && <TheirChange onTake={() => takeTheirs("explorer")} />}
        <fieldset className="contents" disabled={publishing}>
          <TextField
            label={t({
              description: "The heading of a small interactive piece.",
              message: "Title",
            })}
            maxLength={PAGE_LIMITS.line}
            onChange={(title) => change({ ...piece, title })}
            value={piece.title}
          />
          <TextField
            label={t("What people change")}
            maxLength={PAGE_LIMITS.label}
            onChange={(label) => change({ ...piece, control: { ...control, label } })}
            value={control.label}
          />
          <TextField
            label={t("Small heading")}
            maxLength={PAGE_LIMITS.label}
            onChange={(subject) => change({ ...piece, subject })}
            value={piece.subject}
          />
          {listPositions(bars).map((position) => (
            <TextField
              key={position}
              label={
                bars.length > 1
                  ? t("Bar {number}", { number: String(position + 1) })
                  : t({ description: "The one bar of a small drawing.", message: "Bar" })
              }
              maxLength={MAX_BAR_LABEL}
              onChange={(label) =>
                change({
                  ...piece,
                  bars: bars.map((bar, index) => (index === position ? { ...bar, label } : bar)),
                })
              }
              value={bars[position]?.label ?? ""}
            />
          ))}
          {listPositions(control.stops).map((stop) => (
            <StopFields
              isLocked={publishing}
              key={stop}
              onChange={change}
              piece={piece}
              stop={stop}
            />
          ))}
        </fieldset>
        <div className="flex justify-between gap-3">
          <EnterButton
            busy={publishing}
            disabled={!isChanged || drawn.status !== "drawn"}
            size="lg"
            type="submit"
          >
            {t({ description: "Puts an edit live on a company's page.", message: "Publish" })}
          </EnterButton>
          <Button
            disabled={publishing}
            onClick={() =>
              publish({
                message: t("Your page is updated"),
                onPublished: () => router.push(`/dashboard/settings/page?language=${language}`),
                save: () =>
                  publishPageAction({
                    language,
                    set: { explorer: null },
                    was: { explorer: saved },
                  }),
              })
            }
            size="lg"
            variant="ghost"
          >
            {t({
              description: "[company-content] Takes a small piece off a company's page.",
              id: "removeCompanyContent",
              message: "Remove",
            })}
          </Button>
        </div>
      </form>
    </div>
  );
}
