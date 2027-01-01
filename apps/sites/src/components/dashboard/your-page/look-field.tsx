"use client";

import { type CompanyFont } from "@zoonk/core/brands/look/draw-look";
import { type CompanyLook } from "@zoonk/core/brands/look/look-contract";
import { TheirChange } from "@zoonk/editor/changes/their-change";
import { Button } from "@zoonk/ui/components/button";
import { Label } from "@zoonk/ui/components/label";
import { Switch } from "@zoonk/ui/components/switch";
import { OUR_COLORS } from "@zoonk/ui/lib/company-look";
import { RefreshCwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { CornerField } from "./corner-field";
import { FaceField } from "./face-field";
import { FormSample } from "./form-sample";
import { LookColorsField } from "./look-colors";
import { useReadLook } from "./use-read-look";
import { type useShownLook } from "./use-shown-look";

/** Where someone starts whose website nobody read: our own page's colors, in the device's letters. */
const FIRST_LOOK: CompanyLook = {
  colors: OUR_COLORS.light,
  corner: 10,
  dark: null,
  text: { fontId: null, kind: "sans" },
  title: { fontId: null, kind: "sans", tracking: -25, weight: 600 },
};

/** The nearest weight the typeface has. A browser that thickens another one smudges it. */
function fitWeight(weight: number, font: CompanyFont | null): number {
  const near = (font?.files ?? []).map(({ weights: { from, to } }) =>
    Math.min(to, Math.max(from, weight)),
  );

  return near.length > 0
    ? near.reduce((best, one) => (Math.abs(one - weight) < Math.abs(best - weight) ? one : best))
    : weight;
}

/** It comes under what someone pressed, where the bar at the bottom can cover it. */
function bringIntoView(note: HTMLElement | null) {
  note?.scrollIntoView({ block: "nearest" });
}

/** What the company's page wears: a sample of it, then each thing it's made of. */
export function LookField({
  lesson,
  look,
  onChange,
  onTake,
  shown: { drawn, fonts, isDark, onDark, onFonts, scheme },
  title,
  website,
}: Pick<React.ComponentProps<typeof FormSample>, "lesson" | "title"> & {
  look: CompanyLook | null;
  onChange: (look: CompanyLook | null) => void;
  /** Keeps what a teammate published meanwhile. Absent when nobody did. */
  onTake?: () => void;
  shown: ReturnType<typeof useShownLook>;
  /** Such as `acme.com`. */
  website: string | null;
}) {
  const t = useExtracted();
  const id = useId();
  const [last, setLast] = useState(look ?? FIRST_LOOK);

  const { letGo, note, read, reading } = useReadLook({
    look,
    onRead: (found) => {
      onFonts(found.fonts);
      onChange(found.look);
    },
    website,
  });

  function change(changed: CompanyLook | null) {
    letGo();
    onChange(changed);
  }

  return (
    <section aria-labelledby={id} className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <Label className="leading-5" htmlFor={`${id}-switch`} id={id}>
          {t("Your colors and typeface")}
        </Label>
        <Switch
          checked={look !== null}
          id={`${id}-switch`}
          onCheckedChange={(on) => {
            if (look) {
              setLast(look);
            }

            change(on ? last : null);
          }}
        />
      </div>
      {onTake && (
        <TheirChange
          onTake={() => {
            letGo();
            onTake();
          }}
        />
      )}
      {look && (
        <>
          {/* On a wide screen the whole page is beside the form. */}
          <div className="lg:hidden">
            <FormSample lesson={lesson} look={drawn} scheme={scheme} title={title} />
          </div>
          <LookColorsField isDark={isDark} look={look} onChange={change} onDark={onDark} />
          <FaceField
            face={look.title}
            fonts={fonts}
            label={t({
              description: "Over the typeface of a company's page's titles.",
              message: "Titles",
            })}
            onAdded={(font) => onFonts([font])}
            onChange={(picked, font) =>
              change({
                ...look,
                // The space it had fitted the letters it had.
                title: { ...picked, tracking: 0, weight: fitWeight(look.title.weight, font) },
              })
            }
          />
          <FaceField
            face={look.text}
            fonts={fonts}
            label={t({
              description:
                "[page-text] Over the typeface of everything but titles on a company's page.",
              id: "pageText",
              message: "Text",
            })}
            onAdded={(font) => onFonts([font])}
            onChange={(picked) => change({ ...look, text: picked })}
          />
          <CornerField corner={look.corner} onChange={(corner) => change({ ...look, corner })} />
          {website && (
            <div className="flex flex-col items-start gap-2">
              <Button
                busy={reading}
                className="text-muted-foreground text-start"
                edge="start"
                icon={<RefreshCwIcon aria-hidden="true" />}
                onClick={() => void read()}
                variant="ghost"
              >
                {t({
                  description:
                    "Looks at a company's website once more, for its colors and typeface. {website} is like “acme.com”.",
                  message: "Read {website} again",
                  values: { website },
                })}
              </Button>
              <div role="status">
                {note && (
                  <p className="text-muted-foreground scroll-mb-48 text-sm" ref={bringIntoView}>
                    {note}
                  </p>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
