"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type Build, atomFill } from "./molecule-model";
import { useAtomName } from "./use-atom-name";

function useBuildState(build: Build) {
  const t = useExtracted();
  const nameOf = useAtomName();
  const over = build.atoms.find((atom) => atomFill(build, atom) === "over");
  const open = build.atoms.filter((atom) => atomFill(build, atom) === "open").length;

  if (build.atoms.length === 0) {
    return { text: null, tone: "muted" as const };
  }

  if (over) {
    return {
      text: t("{atom} has more bonds than it can make.", { atom: nameOf(over) }),
      tone: "destructive" as const,
    };
  }

  if (open > 0) {
    return {
      text: t(
        "{count, plural, one {# atom has open bonds, shown as dots.} other {# atoms have open bonds, shown as dots.}}",
        { count: open },
      ),
      tone: "muted" as const,
    };
  }

  return { text: t("Every atom has all its bonds."), tone: "success" as const };
}

export function MoleculeStatus({ build }: { build: Build }) {
  const state = useBuildState(build);

  return (
    <p
      className={cn(
        "min-h-lh text-sm leading-snug",
        state.tone === "muted" && "text-muted-foreground",
        state.tone === "destructive" && "text-destructive-text font-medium",
        state.tone === "success" && "text-success-text font-medium",
      )}
    >
      {state.text}
    </p>
  );
}
