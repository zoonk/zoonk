"use client";

import { type WorkFileKind } from "@zoonk/core/schools/work/work-file-names";
import { useExtracted } from "next-intl";

/** "Photo 1" and "File 2": what something sent is called, by its kind and its place among the rest. */
export function useFileName(): (kind: WorkFileKind, number: number) => string {
  const t = useExtracted();

  return (kind, number) =>
    ({
      file: t("File {number, number}", { number }),
      photo: t("Photo {number, number}", { number }),
      voice: t("Recording {number, number}", { number }),
    })[kind];
}
