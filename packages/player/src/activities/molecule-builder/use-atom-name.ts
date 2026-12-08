"use client";

import { useExtracted } from "next-intl";
import { type BuildAtom } from "./molecule-model";
import { useElementName } from "./use-element-name";

export function useAtomName(): (atom: BuildAtom) => string {
  const t = useExtracted();
  const nameOf = useElementName();

  return (atom) =>
    t({
      description: "[joined-parts] Joins an element name and the atom’s number for screen readers.",
      message: "{element} {number}",
      values: { element: nameOf(atom.element), number: atom.id.replace(/^\D+/u, "") },
    });
}
