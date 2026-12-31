"use client";

import { type DrawnLook } from "@zoonk/ui/lib/company-look";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { LookSample } from "@zoonk/ui/patterns/company-page/look-sample";
/* oxlint-disable eslint/new-cap, eslint/no-restricted-imports -- next/font names its loaders after the font, and the studio is only pictured, so nobody waits for these. */
import {
  Bricolage_Grotesque,
  Figtree,
  Fraunces,
  Manrope,
  Plus_Jakarta_Sans,
  Space_Grotesk,
} from "next/font/google";
import { type ReactNode } from "react";
import { type StandIn } from "./stand-ins";

const bricolage = Bricolage_Grotesque({ axes: ["opsz"], preload: false });
const figtree = Figtree({ preload: false });
const fraunces = Fraunces({ axes: ["opsz"], preload: false });
const jakarta = Plus_Jakarta_Sans({ preload: false });
const manrope = Manrope({ preload: false });
const spaceGrotesk = Space_Grotesk({ preload: false });

const SANS = { font: null, kind: "sans" } as const;

type Typeface = { style: { fontFamily: string } };
type Worn = Omit<DrawnLook, "text"> & { faces: { text: Typeface; title: Typeface } };

/** What we'd read on each made-up company's own website. */
const LOOKS: Record<StandIn, Worn> = {
  bikes: {
    colors: { button: "#0f766e", page: "#e6f4ee", text: "#0c2f2a" },
    corner: 14,
    dark: null,
    faces: { text: bricolage, title: bricolage },
    title: { ...SANS, tracking: -30, weight: 700 },
  },
  booking: {
    colors: { button: "#5b3fd1", page: "#ffffff", text: "#1d1633" },
    corner: "pill",
    dark: { button: "#8d78ff", page: "#15102a", text: "#efecff" },
    faces: { text: jakarta, title: jakarta },
    title: { ...SANS, tracking: -30, weight: 700 },
  },
  company: {
    colors: { button: "#1a45f6", page: "#ffffff", text: "#0c1330" },
    corner: 8,
    dark: { button: "#4d74ff", page: "#0c1022", text: "#e9edff" },
    faces: { text: manrope, title: manrope },
    title: { ...SANS, tracking: -30, weight: 700 },
  },
  roastery: {
    colors: { button: "#a3441b", page: "#f8efe2", text: "#33200f" },
    corner: 6,
    dark: null,
    faces: { text: figtree, title: fraunces },
    title: { font: null, kind: "serif", tracking: -20, weight: 600 },
  },
  robots: {
    colors: { button: "#ff6a1a", page: "#101216", text: "#f0f1f4" },
    corner: 2,
    dark: null,
    faces: { text: spaceGrotesk, title: spaceGrotesk },
    title: { ...SANS, tracking: -30, weight: 500 },
  },
};

/** A made-up company's own page, in the colors and typefaces of its website. */
export function StandInLook({ children, company }: { children: ReactNode; company: StandIn }) {
  const { faces, ...look } = LOOKS[company];

  const style: CSSPropertiesWithVariables = {
    "--font-geist-mono": faces.text.style.fontFamily,
    "--font-geist-sans": faces.text.style.fontFamily,
    "--title-font": faces.title.style.fontFamily,
  };

  return (
    <LookSample className="contents" look={{ ...look, text: SANS }} style={style}>
      {children}
    </LookSample>
  );
}
