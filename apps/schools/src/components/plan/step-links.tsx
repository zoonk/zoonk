"use client";

import { getPiecePath } from "@/lib/library-paths";
import { getAskPlanPath } from "@/lib/school-paths";
import { type PlanPage } from "@zoonk/core/schools/teaching/get-plan";
import { type SeenPlan } from "@zoonk/core/schools/teaching/see-plan";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";
import { type PlanStep } from "./plan-parts";

/** What opens from a step: the questions and asking them, or the students' page. */
export function StepLinks({
  kind,
  page: { content, item, shared },
  seen: { class: schoolClass, id, may },
}: {
  kind: PlanStep["kind"];
  page: Pick<PlanPage, "content" | "item" | "shared">;
  seen: SeenPlan;
}) {
  const t = useExtracted();
  const { classId, classSubjectId: subjectId } = schoolClass;
  const at = { itemId: item.id, planId: shared?.id, subjectId };

  if (kind === "check" && content?.hasCheck) {
    return (
      <ListGroup>
        <PictureRow
          open={{ href: getPiecePath({ ...at, piece: "lesson" }) }}
          picture={getKindPicture("test")}
          title={t({
            description: "The questions a teacher asks the class and their answers.",
            message: "The questions",
          })}
        />
        {may.change && (
          <PictureRow
            open={{ href: getAskPlanPath({ classId, planId: id, subjectId }) }}
            picture={getKindPicture("askClass")}
            title={t({
              description: "A teacher asks the whole class at once.",
              message: "Ask the class",
            })}
          />
        )}
      </ListGroup>
    );
  }

  return (
    kind === "practice" &&
    content?.hasWorksheet && (
      <ListGroup>
        <PictureRow
          open={{ href: getPiecePath({ ...at, piece: "sheet" }) }}
          picture={getKindPicture("worksheet")}
          title={content.worksheet.title}
        />
      </ListGroup>
    )
  );
}
