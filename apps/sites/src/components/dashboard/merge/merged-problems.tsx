"use client";

import { publishChangeAction } from "@/lib/dashboard/change-actions";
import { type BrandProblemDetail } from "@zoonk/core/brands/problems/get-brand-problem";
import {
  ListGroup,
  ListRowContent,
  ListRowLinkWithAction,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { usePublish } from "../use-publish";

function SeparateProblem({ problemId }: { problemId: string }) {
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
            publishChangeAction({
              id: problemId,
              model: "BrandProblem",
              set: { mergedIntoId: null },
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
  linkTo,
  separates,
  title,
}: {
  canEdit: boolean;
  linkTo: string;
  /** The problem that leaves. */
  separates: string;
  title: string;
}) {
  return (
    <ListRowLinkWithAction
      action={canEdit && <SeparateProblem problemId={separates} />}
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
