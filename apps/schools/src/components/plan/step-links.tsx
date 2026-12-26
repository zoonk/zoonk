"use client";

import { getAskPlanPath, getPiecePath } from "@/lib/school-paths";
import { type PlanPage } from "@zoonk/core/schools/teaching/get-plan";
import { type PlanClass } from "@zoonk/core/schools/teaching/see-plan";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { HandIcon, ListChecksIcon, PencilLineIcon } from "lucide-react";
import { useExtracted } from "next-intl";

function PieceLink({
  children,
  href,
  icon,
}: {
  children: string;
  href: string;
  icon: React.ReactNode;
}) {
  return (
    <ListGroup>
      <ListRowLink href={href}>
        <ListRowIcon>{icon}</ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{children}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  );
}

/** What opens from a step: the questions, asking them, and the students' page. */
export function useStepLinks({
  page: { content, item, shared },
  planId,
  schoolClass: { classId, classSubjectId },
}: {
  page: Pick<PlanPage, "content" | "item" | "shared">;
  /** The planned class, once it's saved. */
  planId: string | null;
  schoolClass: PlanClass;
}): Partial<Record<"check" | "practice", React.ReactNode>> {
  const t = useExtracted();
  const at = { itemId: item.id, planId: shared?.id, subjectId: classSubjectId };

  return {
    check: content?.hasCheck && (
      <>
        <PieceLink href={getPiecePath({ ...at, piece: "check" })} icon={<ListChecksIcon />}>
          {t("Quick check")}
        </PieceLink>
        {planId && (
          <PieceLink
            href={getAskPlanPath({ classId, planId, subjectId: classSubjectId })}
            icon={<HandIcon />}
          >
            {t({ description: "A teacher asks the whole class at once.", message: "Ask everyone" })}
          </PieceLink>
        )}
      </>
    ),
    practice: content?.hasWorksheet && (
      <PieceLink href={getPiecePath({ ...at, piece: "sheet" })} icon={<PencilLineIcon />}>
        {content.worksheet.title}
      </PieceLink>
    ),
  };
}
