"use client";

import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { useMakeFromWords } from "./library-search";

/** Words no topic answers, a press from being a lesson. */
export function NothingFound({ typed }: { typed: string }) {
  const t = useExtracted();
  const make = useMakeFromWords();

  if (!make) {
    return (
      <p className="text-muted-foreground text-base" role="status">
        {t("Nothing found. Try other words.")}
      </p>
    );
  }

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          // oxlint-disable-next-line zoonk/main-action-in-bar -- On the page's cover.
          <EnterButton onClick={make} size="lg">
            {t({
              description: "[button] Has a topic's plan and lessons written.",
              message: "Make it for me",
            })}
          </EnterButton>
        }
        line={t("Takes about 10 minutes")}
        picture={getKindPicture("ai")}
        title={t({
          description: "Offers a lesson on what somebody typed and nobody has yet.",
          message: "Make a lesson about “{typed}”",
          values: { typed },
        })}
      />
    </CoverShelf>
  );
}
