"use client";

import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import { TextField } from "@zoonk/editor/changes/text-field";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { NamePart } from "./name-part";
import { useAddPart } from "./use-add-part";
import { type SheetState } from "./use-sheets";

/** A chapter's name, for a new one, or for one a translation hasn't said yet. */
export function NameChapter({
  course: { chapters, id: courseId, title: courseTitle },
  originalId,
  sheet,
}: {
  course: BrandCourseDetail;
  originalId?: string;
  sheet: SheetState;
}) {
  const t = useExtracted();
  const { add, adding } = useAddPart();
  const [firstName, setFirstName] = useState("");
  const [first, another] = chapters;

  // Nobody read the name of an only chapter, which is the course's own until a second one stands beside it.
  const asksFirst = !originalId && first !== undefined && !another && first.title === courseTitle;

  return (
    <NamePart
      before={
        asksFirst && (
          <TextField
            label={t({
              description:
                "The name of a course's first chapter, asked when a second one is added after it.",
              message: "First chapter",
            })}
            maxLength={PAGE_LESSON_LIMITS.title}
            onChange={setFirstName}
            value={firstName}
          />
        )
      }
      busy={adding}
      isReady={!asksFirst || firstName.trim() !== ""}
      label={asksFirst ? t("New chapter") : t("Chapter name")}
      onSend={(title) =>
        add({
          courseId,
          message: originalId ? t("Updated") : t("Chapter added"),
          onAdded: sheet.onDone,
          opens: false,
          part: {
            courseId,
            kind: "chapter",
            title,
            ...(originalId && { originalId }),
            ...(asksFirst && {
              first: { id: first.id, title: firstName.trim(), was: first.title },
            }),
          },
        })
      }
      send={originalId ? t("Save") : undefined}
      sheet={sheet}
      title={originalId ? t("Chapter name") : t("New chapter")}
    />
  );
}
