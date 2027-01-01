"use client";

import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { useMakeFromWords } from "./library-search";

function useMakeTitle() {
  const t = useExtracted();

  return (typed: string) =>
    t({
      description: "Offers a lesson on what somebody typed and nobody has yet.",
      message: "Make a lesson about “{typed}”",
      values: { typed },
    });
}

/** Under what was found, for a sentence none of it answers. */
export function MakeInstead({ typed }: { typed: string }) {
  const make = useMakeFromWords();
  const nameIt = useMakeTitle();

  return (
    make &&
    typed.includes(" ") && (
      <Button className="max-w-full self-start" onClick={make} size="lg" variant="outline">
        <span className="truncate">{nameIt(typed)}</span>
      </Button>
    )
  );
}

/** Words no topic answers, a press from being a lesson. */
export function NothingFound({ typed }: { typed: string }) {
  const t = useExtracted();
  const make = useMakeFromWords();
  const nameIt = useMakeTitle();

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
          <EnterButton onClick={make} size="lg">
            {t({
              description: "[button] Has a lesson written about what somebody typed.",
              message: "Make the lesson",
            })}
          </EnterButton>
        }
        line={t("Ready in about 10 minutes")}
        picture={getKindPicture("ai")}
        title={nameIt(typed)}
      />
    </CoverShelf>
  );
}
