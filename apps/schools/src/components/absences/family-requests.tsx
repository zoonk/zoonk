"use client";

import { usePersonReasons } from "@/components/people/use-person-reasons";
import { type FamilyRequest, useRequestWords } from "@/components/today/leaders/use-request-words";
import { answerFamilyRequestAction } from "@/lib/family-actions";
import { getPersonPartPath } from "@/lib/person-paths";
import { useChange } from "@/lib/use-change";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFaces } from "@zoonk/learn/_components/cover-faces";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ON_COVER_CLASS, SchoolCover } from "../look/school-cover";

/** Yes and no weigh the same: the office knows what a judge said, and we don't. */
function Answers({ request }: { request: Extract<FamilyRequest, { what: "add" | "remove" }> }) {
  const t = useExtracted();
  const { childId, id } = request;

  const { change, pending } = useChange({
    ...usePersonReasons(),
    alreadyAnswered: t("Somebody already answered this one"),
  });

  const answer = (isYes: boolean) =>
    change(() => answerFamilyRequestAction({ isYes, personId: childId, requestId: id }));

  return (
    <>
      <Button
        className={ON_COVER_CLASS}
        disabled={pending}
        onClick={() => answer(false)}
        size="lg"
        variant="outline"
      >
        {t({ description: "[pass-option] An answer to a question on the screen.", message: "No" })}
      </Button>
      <Button
        className={ON_COVER_CLASS}
        disabled={pending}
        onClick={() => answer(true)}
        size="lg"
        variant="outline"
      >
        {t({ description: "[pass-option] An answer to a question on the screen.", message: "Yes" })}
      </Button>
    </>
  );
}

/**
 * What families ask the school to change, each as a question. One about a child's health opens with the rest of it,
 * which asks for a second step.
 */
export function FamilyRequests({ requests }: { requests: readonly FamilyRequest[] }) {
  const t = useExtracted();
  const say = useRequestWords();

  return (
    <div
      className={cn("grid gap-4", requests.length > 1 && "lg:grid-cols-2")}
      data-slot="family-requests"
    >
      {requests.map((request) => (
        <CoverShelf key={request.id}>
          <SchoolCover
            actions={
              request.what === "alert" ? (
                <EnterLink
                  href={getPersonPartPath({ part: "health", personId: request.childId })}
                  size="lg"
                >
                  {t({
                    description: "[button] Opens what a school knows about a child's health.",
                    message: "See health",
                  })}
                </EnterLink>
              ) : (
                <Answers request={request} />
              )
            }
            art={<CoverFaces people={[{ id: request.childId, name: request.child }]} />}
            ground="needed"
            line={t("Asked by {name}", { name: request.by })}
            title={say(request)}
          />
        </CoverShelf>
      ))}
    </div>
  );
}
