"use client";

import { type DraftPlace } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { PlaceDrawing, PlaceKey } from "@zoonk/player/lesson/_components/product-place";
import { toOpened } from "@zoonk/player/lesson/_utils/product-place";
import { FieldError } from "@zoonk/ui/components/field";
import { FileButton } from "@zoonk/ui/components/file-button";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { cn } from "@zoonk/ui/lib/utils";
import { ImagePlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { fileInputProps, useTakeFiles } from "./pick-picture";
import { TheirWords, type Theirs } from "./their-words";
import { type Tell } from "./use-problems";

type Kind = DraftPlace["kind"];

const HAS_VALUE: ReadonlySet<Kind> = new Set(["choose", "type"]);

const FIELD_CLASS =
  "placeholder:text-muted-foreground/70 field-sizing-content max-w-full min-w-24 rounded-sm bg-transparent text-[length:inherit] outline-none focus-visible:ring-2 focus-visible:ring-ring/50 pointer-coarse:text-base";

/** The product's own names, which a phone's keyboard would otherwise correct. */
const AS_TYPED = { autoCapitalize: "off", autoComplete: "off", spellCheck: false } as const;

function useKindNames(): Record<Kind, string> {
  const t = useExtracted();

  return {
    choose: t({ description: "What a step of a lesson draws: an option.", message: "An option" }),
    keys: t({ description: "What a step of a lesson draws: keys to press.", message: "Keys" }),
    open: t({
      description: "What a step of a lesson draws: a page, a menu, a file or an address to open.",
      message: "A page or a file",
    }),
    press: t({ description: "What a step of a lesson draws: a button.", message: "A button" }),
    see: t({ description: "What a step of a lesson draws: words that come up.", message: "Words" }),
    turnOn: t({ description: "What a step of a lesson draws: a switch.", message: "A switch" }),
    type: t({
      description: "What a step of a lesson draws: a field to type in.",
      message: "A field",
    }),
  };
}

export function PlaceField({
  onChange,
  onFiles,
  place,
  tell,
  theirsAt,
}: {
  onChange: (place: DraftPlace) => void;
  onFiles: (files: File[]) => void;
  place: DraftPlace;
  tell: Tell;
  theirsAt: (field: string) => Theirs;
}) {
  const t = useExtracted();
  const take = useTakeFiles(onFiles);
  const names = useKindNames();
  const { kind, label, path, value } = place;
  const problem = tell("place.label") ?? tell("place.path") ?? tell("place.value");

  const name = (
    <input
      {...AS_TYPED}
      aria-invalid={tell("place.label") ? true : undefined}
      aria-label={t({
        description: "The name of the button, setting or field a step of a lesson is about.",
        message: "Its name",
      })}
      className={cn(FIELD_CLASS, (kind === "press" || kind === "see") && "text-center")}
      onChange={(event) => onChange({ ...place, label: event.target.value })}
      placeholder={t({
        description: "Example of the name of a button in an invoicing product.",
        message: "Send invoice",
      })}
      value={label}
    />
  );

  return (
    <div className="flex flex-col gap-3">
      <PlaceDrawing
        className={cn(problem && "border-destructive")}
        kind={kind}
        label={kind === "keys" ? <PlaceKey>{name}</PlaceKey> : name}
        opens={toOpened(label)}
        path={
          <input
            {...AS_TYPED}
            aria-invalid={tell("place.path") ? true : undefined}
            aria-label={t({
              description: "Where in the product a button or a setting is.",
              message: "Where it is",
            })}
            className={cn(FIELD_CLASS, "text-center")}
            onChange={(event) => onChange({ ...place, path: event.target.value })}
            placeholder={t({
              description: "Example of where something is in an invoicing product.",
              message: "Invoices > New",
            })}
            value={path}
          />
        }
        value={
          HAS_VALUE.has(kind) && (
            <input
              {...AS_TYPED}
              aria-invalid={tell("place.value") ? true : undefined}
              aria-label={
                kind === "type"
                  ? t({ description: "In a field of the product.", message: "What they type" })
                  : t({ description: "In a setting of the product.", message: "What they choose" })
              }
              className={FIELD_CLASS}
              onChange={(event) => onChange({ ...place, value: event.target.value })}
              placeholder={
                kind === "type"
                  ? "ana@example.com"
                  : t({
                      description: "Example of an option of a setting in an invoicing product.",
                      message: "Every month",
                    })
              }
              value={value}
            />
          )
        }
      />
      <div className="flex items-center justify-between gap-3">
        <NativeSelect
          aria-label={t({
            description: "Picks what a step of a lesson draws: a button, a field and so on.",
            message: "What to draw",
          })}
          onChange={(event) => {
            const next = Object.keys(names).find((key): key is Kind => key === event.target.value);

            if (next) {
              onChange({ ...place, kind: next, value: HAS_VALUE.has(next) ? value : "" });
            }
          }}
          value={kind}
        >
          {Object.entries(names).map(([key, words]) => (
            <NativeSelectOption key={key} value={key}>
              {words}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <FileButton {...fileInputProps(take)} size="lg">
          <ImagePlusIcon aria-hidden="true" data-icon="inline-start" />
          {t({
            description: "Puts a real picture where a step of a lesson has a drawing.",
            message: "Use a picture",
          })}
        </FileButton>
      </div>
      {problem && <FieldError>{problem}</FieldError>}
      {(["label", "path", "value"] as const).map((field) => (
        <TheirWords
          key={field}
          onTake={(words) => onChange({ ...place, [field]: words })}
          theirs={theirsAt(field)}
        />
      ))}
    </div>
  );
}
