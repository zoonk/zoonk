"use client";

import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { useMediaQuery } from "@zoonk/ui/hooks/use-media-query";
import { readRules, walk } from "./mode-styles";

export const REDUCED_CLASS = "ds-motion-reduce";

export function useDeviceReducesMotion(): boolean {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}

function buildReducedCss(): string {
  const declarations: string[] = [];

  for (const sheet of document.styleSheets) {
    const rules = readRules(sheet);

    if (rules) {
      walk(rules, [], (scope, style, conditions) => {
        if (scope === "root" && conditions.some((text) => /reduced-motion:\s*reduce/u.test(text))) {
          for (const property of style) {
            if (property.startsWith("--")) {
              declarations.push(`${property}: ${style.getPropertyValue(property).trim()};`);
            }
          }
        }
      });
    }
  }

  return `.${REDUCED_CLASS} { ${declarations.join(" ")} }`;
}

let reducedCss: string | null = null;

function getReducedCss(): string {
  reducedCss ??= buildReducedCss();
  return reducedCss;
}

function getServerCss(): string {
  return "";
}

export function useReducedMotionCss(): string {
  return useBrowserValue(getReducedCss, getServerCss);
}
