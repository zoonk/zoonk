"use client";

import { useRelationName } from "@/components/people/role-name";
import { usePersonReasons } from "@/components/people/use-person-reasons";
import { answerFamilyRequestAction } from "@/lib/family-actions";
import { settleAskedAlertAction } from "@/lib/people-actions";
import { getStudentPath } from "@/lib/school-paths";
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
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type Request = z.output<typeof seeFamilyRequests.output>[number];
type AdultRequest = Extract<Request, { what: "add" | "remove" }>;
type AlertRequest = Extract<Request, { what: "alert" }>;

/**
 * What a family says is wrong or missing in what everyone knows about their child. Whoever answers changes it on
 * the child's page, then says it's done.
 */
function AlertRow({
  onDone,
  pending,
  request: { by, child, childId, words },
}: {
  onDone: () => void;
  pending: boolean;
  request: AlertRequest;
}) {
  const t = useExtracted();

  return (
    <ListRow className="flex-wrap items-center gap-y-3">
      <ListRowContent>
        <ListRowTitle className="whitespace-pre-line">{`“${words}”`}</ListRowTitle>
        <ListRowDescription>
          {t({
            description:
              "Under what a parent wrote about their child's health. {name} is the parent and {child} the child.",
            message: "{name}, about {child}’s health",
            values: { child, name: by },
          })}
        </ListRowDescription>
      </ListRowContent>
      <span className="flex gap-2">
        <Button disabled={pending} onClick={onDone} size="lg" variant="outline">
          {t({ description: "[button] Something was taken care of.", message: "Done" })}
        </Button>
        <LearnLink
          className={buttonVariants({ size: "lg" })}
          href={`${getStudentPath(childId)}#health`}
        >
          {t("Change it")}
        </LearnLink>
      </span>
    </ListRow>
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
            const { childId, id } = request;

            return (
              <AlertRow
                key={id}
                onDone={() =>
                  change(() => settleAskedAlertAction({ personId: childId, requestId: id }))
                }
                pending={pending}
                request={request}
              />
            );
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
