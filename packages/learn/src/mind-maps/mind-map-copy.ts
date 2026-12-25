"use client";

import { type ChapterMindMapView } from "@zoonk/core/mind-maps/mind-map-contract";
import { useExtracted } from "next-intl";
import { type MindMapShown } from "./use-mind-map-request";

/**
 * Where the row sits changes only its words: the chapter page names it "Mind map" and says no
 * more until there's a cost or a wait to tell; the Mind maps page (`library`) names the chapter,
 * and uses the row only for maps not made yet.
 */
export type MindMapRowPlace = "chapter" | "library";

/**
 * The Mind maps page says once, above its rows, what writing the lessons costs (`NotMadeYet`), and
 * each row says how many only where they count toward the free lessons.
 */
function useAvailableLine({ place, plus, view }: MindMapCopyInput): string | null {
  const t = useExtracted();
  const writesLessons = view.lessonsToWrite > 0;

  const count = view.lessonsToWrite;

  if (writesLessons && place === "library") {
    return plus
      ? null
      : t("{count, plural, one {# lesson to write} other {# lessons to write}}", { count });
  }

  if (writesLessons) {
    return plus
      ? t(
          "{count, plural, one {# lesson gets written first, so it takes a few minutes.} other {# lessons get written first, so it takes a few minutes.}}",
          { count },
        )
      : t(
          "{count, plural, one {# lesson gets written first and counts toward your free lessons.} other {# lessons get written first and count toward your free lessons.}}",
          { count },
        );
  }

  return null;
}

export type MindMapCopyInput = {
  place: MindMapRowPlace;
  plus: boolean;
  shown: MindMapShown;
  view: ChapterMindMapView;
};

function useReadyLine({ view }: MindMapCopyInput): string | null {
  const t = useExtracted();
  return view.image ? null : t("Shown as text");
}

/** On the chapter's page, a map on its way says so in place of its name. */
export function useRowWords(input: MindMapCopyInput): { line: string | null; title: string } {
  const t = useExtracted();
  const available = useAvailableLine(input);
  const ready = useReadyLine(input);
  const { place, shown, view } = input;
  const title = place === "chapter" ? t("Mind map") : view.title;

  if (shown === "writingLessons") {
    const wait = t("Writing the lessons, then the mind map…");

    return place === "chapter"
      ? { line: t("This takes a few minutes. You can leave; it’ll be here."), title: wait }
      : { line: wait, title };
  }

  if (shown === "drawing") {
    const wait = t("Drawing the mind map…");

    return place === "chapter"
      ? { line: t("About half a minute. You can leave; it’ll be here."), title: wait }
      : { line: wait, title };
  }

  if (shown === "failed") {
    return { line: t("It couldn’t be made this time."), title };
  }

  if (shown === "unreachable") {
    return { line: t("We couldn’t reach the server. Check your connection."), title };
  }

  return { line: shown === "ready" ? ready : available, title };
}
