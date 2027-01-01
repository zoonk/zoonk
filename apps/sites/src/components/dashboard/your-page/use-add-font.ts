"use client";

import { addFontAction } from "@/lib/dashboard/page-actions";
import { type CompanyFont } from "@zoonk/core/brands/look/draw-look";
import { MOST_FONT_BYTES, MOST_FONT_FILES } from "@zoonk/core/brands/look/font-limits";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";

/** Why it isn't here, with the name of the file it's about. Null for all of them. */
export type FontProblem = { file: string | null; words: string };

const KILOBYTES = 1000;

/** Sends the files of one typeface, and says what's wrong with each one we can't use. */
export function useAddFont() {
  const t = useExtracted();
  const [adding, startTransition] = useTransition();
  const [problems, setProblems] = useState<FontProblem[]>([]);

  const reasons = {
    tooBig: t("Over {size} KB, so a phone would wait for it.", {
      size: String(MOST_FONT_BYTES / KILOBYTES),
    }),
    unreadable: t("We can’t read this one. Use a WOFF2, WOFF, TTF or OTF file."),
  };

  const refuse = (words: string) => setProblems([{ file: null, words }]);

  const tooMany = t("Choose up to {count} files of one typeface.", {
    count: String(MOST_FONT_FILES),
  });

  function add(files: readonly File[], onAdded: (font: CompanyFont) => void) {
    const large = files.filter(({ size }) => size > MOST_FONT_BYTES);

    if (files.length > MOST_FONT_FILES) {
      refuse(tooMany);
      return;
    }

    if (large.length > 0) {
      setProblems(large.map(({ name }) => ({ file: name, words: reasons.tooBig })));
      return;
    }

    startTransition(async () => {
      setProblems([]);
      const { data } = await safeAsync(() => addFontAction([...files]));

      startTransition(() => {
        if (data?.status === "added") {
          onAdded(data.font);
        } else if (data?.status === "refused") {
          setProblems(
            data.problems.map(({ file, problem }) => ({
              file: files[file]?.name ?? null,
              words: reasons[problem],
            })),
          );
        } else if (data?.status === "tooMany") {
          refuse(tooMany);
        } else {
          refuse(
            data?.status === "limited"
              ? t("That’s all for today. Try again tomorrow.")
              : t("That didn’t work. Try again."),
          );
        }
      });
    });
  }

  return { add, adding, forget: () => setProblems([]), problems };
}
