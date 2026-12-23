"use client";

import { type BrandProblemDetail } from "@zoonk/core/brands/problems/get-brand-problem";
import { publishEditAction } from "@zoonk/dashboard/changes/change-actions";
import { usePublish } from "@zoonk/dashboard/changes/use-publish";
import {
  ListGroup,
  ListRowContent,
  ListRowLinkWithAction,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

function SeparateProblem({ from, problemId }: { from: string; problemId: string }) {
  const t = useExtracted();
  const { publish, publishing } = usePublish();

  return (
    <Button
      busy={publishing}
      className="shrink-0"
      onClick={() =>
        publish({
          message: t({ description: "Two problems no longer count as one.", message: "Separated" }),
          save: () =>
            publishEditAction({
              id: problemId,
              model: "BrandProblem",
              set: { mergedIntoId: null },
              was: { mergedIntoId: from },
            }),
        })
      }
      size="sm"
      variant="outline"
    >
      {t({ description: "Stops counting two problems as one.", message: "Separate" })}
    </Button>
  );
}

function ProblemRow({
  canEdit,
  from,
  linkTo,
  separates,
  title,
}: {
  canEdit: boolean;
  /** The problem it leaves. */
  from: string;
  linkTo: string;
  /** The problem that leaves. */
  separates: string;
  title: string;
}) {
  return (
    <ListRowLinkWithAction
      action={canEdit && <SeparateProblem from={from} problemId={separates} />}
      href={`/dashboard/problems/${linkTo}`}
    >
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
    </ListRowLinkWithAction>
  );
}

/** What counts together with this problem, each with the way to part again. */
export function MergedProblems({
  canEdit,
  problem: { id, merged, mergedInto },
}: {
  canEdit: boolean;
  problem: Pick<BrandProblemDetail, "id" | "merged" | "mergedInto">;
}) {
  const t = useExtracted();

  return (
    <>
      {mergedInto && (
        <PageSection>
          <PageSectionTitle>{t("Counted together with")}</PageSectionTitle>
          <ListGroup>
            <ProblemRow
              canEdit={canEdit}
              from={mergedInto.id}
              linkTo={mergedInto.id}
              separates={id}
              title={mergedInto.title}
            />
          </ListGroup>
        </PageSection>
      )}
      {merged.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Also counts")}</PageSectionTitle>
          <ListGroup>
            {merged.map((part) => (
              <ProblemRow
                canEdit={canEdit}
                from={id}
                key={part.id}
                linkTo={part.id}
                separates={part.id}
                title={part.title}
              />
            ))}
          </ListGroup>
        </PageSection>
      )}
    </>
  );
}
