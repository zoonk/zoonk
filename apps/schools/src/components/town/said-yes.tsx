"use client";

import { answerSchoolAction } from "@/lib/town-actions";
import { useChange } from "@/lib/use-change";
import { type TownStart } from "@zoonk/core/schools/town/town-start";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFaces } from "@zoonk/learn/_components/cover-faces";
import { Button } from "@zoonk/ui/components/button";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ON_COVER_CLASS, SchoolCover } from "../look/school-cover";

type Ask = TownStart["asks"][number];
export type SaidYes = Ask & { by: NonNullable<Ask["by"]> };

function SaidYesCover({ school, townId }: { school: SaidYes; townId: string }) {
  const t = useExtracted();
  const { by, id: insideId, isHere, name } = school;

  const { change, pending } = useChange({
    alreadyHere: t("Somebody already runs {school} on your list. Take that one off first.", {
      school: name,
    }),
    answered: t("They aren’t waiting anymore."),
    changed: t("Somebody else answers for {school} now. Look again.", { school: name }),
    inAnotherTown: t("{school} is with another town now.", { school: name }),
    notYours: t("Only someone who runs your town’s office for good can do this."),
  });

  const answer = (isYes: boolean) =>
    change(() => answerSchoolAction({ insideId, isYes, schoolId: townId, seen: by }), {
      onDone: () => {
        if (isYes) {
          showSuccessToast(t("{school} is with you now", { school: name }));
        }
      },
    });

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          <>
            <Button
              className={ON_COVER_CLASS}
              disabled={pending}
              onClick={() => answer(false)}
              size="lg"
              type="button"
              variant="outline"
            >
              {t({
                description: "[pass-option] No, this person doesn't run that school.",
                message: "No",
              })}
            </Button>
            {!isHere && (
              <Button
                className={ON_COVER_CLASS}
                disabled={pending}
                onClick={() => answer(true)}
                size="lg"
                type="button"
                variant="outline"
              >
                {t({
                  description:
                    "[pass-option] Yes, this person runs that school, so it joins the town.",
                  message: "Yes",
                })}
              </Button>
            )}
          </>
        }
        art={<CoverFaces people={[{ id: by.email, name: by.name || by.email }]} />}
        ground="needed"
        line={
          <FactSegments
            facts={[
              by.name && by.email,
              isHere && t("Somebody already runs this school on your list"),
            ]}
          />
        }
        title={t({
          description:
            "Asks a town's office about somebody who said yes for one of its schools. Only the office knows if they run it.",
          message: "Does {name} run {school}?",
          values: { name: by.name || by.email, school: name },
        })}
      />
    </CoverShelf>
  );
}

/** Whoever said yes for a school. Only the office knows if they run it, so nothing is shared until it says so. */
export function SaidYesSchools({
  schools,
  townId,
}: {
  schools: readonly SaidYes[];
  townId: string;
}) {
  return (
    <div className={cn("grid gap-4", schools.length > 1 && "lg:grid-cols-2")}>
      {schools.map((school) => (
        <SaidYesCover key={school.id} school={school} townId={townId} />
      ))}
    </div>
  );
}
