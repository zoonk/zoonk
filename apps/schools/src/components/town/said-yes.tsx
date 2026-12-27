"use client";

import { answerSchoolAction } from "@/lib/town-actions";
import { useChange } from "@/lib/use-change";
import { type TownStart } from "@zoonk/core/schools/town/town-start";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";

type Ask = TownStart["asks"][number];
export type SaidYes = Ask & { by: NonNullable<Ask["by"]> };

function SaidYesRow({ school, townId }: { school: SaidYes; townId: string }) {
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
    <ListRow className="flex-col gap-y-1 pb-3 sm:flex-row sm:items-center sm:pb-0">
      <ListRowContent className="py-2.5">
        <ListRowTitle>{by.name || by.email}</ListRowTitle>
        <ListRowDescription className="wrap-anywhere">
          {[
            by.name && by.email,
            name,
            isHere && t("Somebody already runs this school on your list"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </ListRowDescription>
      </ListRowContent>
      <div className="flex shrink-0 gap-2">
        {!isHere && (
          <Button
            aria-label={t("Yes, they run {school}", { school: name })}
            busy={pending}
            onClick={() => answer(true)}
            size="lg"
            type="button"
          >
            {t({
              description: "[pass-option] Yes, this person runs that school, so it joins the town.",
              message: "Yes",
            })}
          </Button>
        )}
        <Button
          aria-label={t("No, they don’t run {school}", { school: name })}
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
      </div>
    </ListRow>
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
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t("{count, plural, one {Do they run this school?} other {Do they run these schools?}}", {
          count: schools.length,
        })}
      </PageSectionTitle>
      <ListGroup>
        {schools.map((school) => (
          <SaidYesRow key={school.id} school={school} townId={townId} />
        ))}
      </ListGroup>
    </PageSection>
  );
}
