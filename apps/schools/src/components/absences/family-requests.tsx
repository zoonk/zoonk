"use client";

import { useRelationName } from "@/components/people/role-name";
import { usePersonReasons } from "@/components/people/use-person-reasons";
import { answerFamilyRequestAction } from "@/lib/family-actions";
import { useChange } from "@/lib/use-change";
import { type seeFamilyRequests } from "@zoonk/core/schools/families/family-people";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type Request = z.output<typeof seeFamilyRequests.output>[number];

/** Who a family wants to add to a child, or take off. The office knows what a judge said, and we don't. */
export function FamilyRequests({ requests }: { requests: readonly Request[] }) {
  const t = useExtracted();
  const nameRelation = useRelationName();

  const { change, pending } = useChange({
    ...usePersonReasons(),
    alreadyAnswered: t("Somebody already answered this one"),
  });

  const answer = ({ childId, id }: Request, isYes: boolean) =>
    change(() => answerFamilyRequestAction({ isYes, personId: childId, requestId: id }));

  return (
    <PageSection data-slot="family-requests">
      <PageSectionTitle>{t("Families asked")}</PageSectionTitle>
      <ListGroup>
        {requests.map((request) => {
          const { by, child, id, name, relation, what } = request;

          return (
            <ListRow className="flex-wrap items-center gap-y-3" key={id}>
              <ListRowContent>
                <ListRowTitle>
                  {what === "add"
                    ? t({
                        description:
                          "A family asks the office to let another adult pick a child up.",
                        message: "{name} can pick up {child}?",
                        values: { child, name },
                      })
                    : t({
                        description: "A family asks the office to take an adult off a child.",
                        message: "Take {name} off {child}?",
                        values: { child, name },
                      })}
                </ListRowTitle>
                <ListRowDescription>
                  {[nameRelation(relation), t("Asked by {name}", { name: by })].join(" · ")}
                </ListRowDescription>
              </ListRowContent>
              <span className="flex gap-2">
                <Button
                  disabled={pending}
                  onClick={() => answer(request, false)}
                  size="lg"
                  variant="outline"
                >
                  {t({
                    description: "[pass-option] An answer to a question on the screen.",
                    message: "No",
                  })}
                </Button>
                <Button disabled={pending} onClick={() => answer(request, true)} size="lg">
                  {t({
                    description: "[pass-option] An answer to a question on the screen.",
                    message: "Yes",
                  })}
                </Button>
              </span>
            </ListRow>
          );
        })}
      </ListGroup>
    </PageSection>
  );
}
