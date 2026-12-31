"use client";

import { type CompanyLook, type LookColors } from "@zoonk/core/brands/look/look-contract";
import { Toggle } from "@zoonk/ui/components/toggle";
import { cn } from "@zoonk/ui/lib/utils";
import { MoonIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Not words, so no language changes them. */
const LETTERS = "Aa";

function ColorSquare({
  children,
  label,
  onChange,
  page,
  value,
}: {
  children?: React.ReactNode;
  label: string;
  onChange: (color: string) => void;
  /** What it sits on, on the page. */
  page: string;
  value: string;
}) {
  return (
    <span
      className={cn(
        "border-input press relative flex size-12 items-center justify-center rounded-xl border",
        "has-focus-visible:outline-ring has-focus-visible:outline-3 has-focus-visible:outline-offset-2",
      )}
      style={{ backgroundColor: page }}
    >
      {children}
      <input
        aria-label={label}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
        onChange={(event) => onChange(event.target.value)}
        type="color"
        value={value}
      />
    </span>
  );
}

/** The page's three colors, each drawn as what it colors, and its dark three behind a moon. */
export function LookColorsField({
  isDark,
  look,
  onChange,
  onDark,
}: {
  isDark: boolean;
  look: CompanyLook;
  onChange: (look: CompanyLook) => void;
  onDark: (isDark: boolean) => void;
}) {
  const t = useExtracted();
  const colors = (isDark && look.dark) || look.colors;

  const change = (changed: Partial<LookColors>) =>
    onChange({ ...look, [isDark && look.dark ? "dark" : "colors"]: { ...colors, ...changed } });

  return (
    <div className="flex items-center gap-3">
      <ColorSquare
        label={t("Page color")}
        onChange={(page) => change({ page })}
        page={colors.page}
        value={colors.page}
      />
      <ColorSquare
        label={t("Text color")}
        onChange={(text) => change({ text })}
        page={colors.page}
        value={colors.text}
      >
        <span aria-hidden="true" className="text-base font-semibold" style={{ color: colors.text }}>
          {LETTERS}
        </span>
      </ColorSquare>
      <ColorSquare
        label={t("Button color")}
        onChange={(button) => change({ button })}
        page={colors.page}
        value={colors.button}
      >
        <span
          aria-hidden="true"
          className="h-3.5 w-7 rounded-full"
          style={{ backgroundColor: colors.button }}
        />
      </ColorSquare>
      {look.dark && (
        <Toggle
          aria-label={t({
            description:
              "Turns to the colors a company's page has on devices in dark mode, to see and change them.",
            message: "Dark mode colors",
          })}
          className="ms-auto -me-2.5"
          onPressedChange={onDark}
          pressed={isDark}
        >
          <MoonIcon aria-hidden="true" />
        </Toggle>
      )}
    </div>
  );
}
