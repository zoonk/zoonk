"use client";

import { useRelationName } from "@/components/people/role-name";
import { usePersonReasons } from "@/components/people/use-person-reasons";
import { answerFamilyRequestAction } from "@/lib/family-actions";
import { getStudentPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type seeFamilyRequests } from "@zoonk/core/schools/families/family-people";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type Request = z.output<typeof seeFamilyRequests.output>[number];
type AdultRequest = Extract<Request, { what: "add" | "remove" }>;
type AlertRequest = Extract<Request, { what: "alert" }>;

/**
 * A family says something's wrong or missing in what everyone knows about their child's health. What they wrote
 * opens with the rest of it, on the child's page.
 */
function AlertRow({ request: { by, child, childId } }: { request: AlertRequest }) {
  const t = useExtracted();

  return (
    <ListRowLink href={`${getStudentPath(childId)}#health`}>
      <ListRowContent>
        <ListRowTitle>
          {t({
            description:
              "A parent says something is wrong or missing in what the school knows about a child's health.",
            message: "Change what everyone knows about {child}’s health?",
            values: { child },
          })}
        </ListRowTitle>
        <ListRowDescription>{t("Asked by {name}", { name: by })}</ListRowDescription>
      </ListRowContent>
    </ListRowLink>
  );
}

/** Who a family wants to add to a child, or take off. The office knows what a judge said, and we don't. */
export function FamilyRequests({ requests }: { requests: readonly Request[] }) {
  const t = useExtracted();
  const nameRelation = useRelationName();

  const { change, pending } = useChange({
    ...usePersonReasons(),
    alreadyAnswered: t("Somebody already answered this one"),
  });

  const answer = ({ childId, id }: AdultRequest, isYes: boolean) =>
    change(() => answerFamilyRequestAction({ isYes, personId: childId, requestId: id }));

  return (
    <PageSection data-slot="family-requests">
      <PageSectionTitle>{t("Families asked")}</PageSectionTitle>
      <ListGroup>
        {requests.map((request) => {
          if (request.what === "alert") {
            return <AlertRow key={request.id} request={request} />;
          }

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
