"use client";

import { BRAND_PRICES } from "@zoonk/company-prices/brand-amounts";
import { useEstimatedPrice } from "@zoonk/company-prices/estimated-price";
import { TextField } from "@zoonk/editor/changes/text-field";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { MAX_PART_TEXT, MAX_PART_TITLE, PartDrawer } from "./part-drawer";
import { useAddPart } from "./use-add-part";
import { type SheetState } from "./use-sheets";

/** Where it goes: a lesson in a chapter, or a chapter in the course. */
export type PartPlace = { chapterId: string; kind: "lesson" } | { kind: "chapter" };

/** A new lesson, or a new chapter with its first one. We write it, or they do. */
export function AddPart({
  courseId,
  place,
  sheet,
}: {
  courseId: string;
  place: PartPlace;
  sheet: SheetState;
}) {
  const t = useExtracted();
  const price = useEstimatedPrice(useAppLocale());
  const { add, adding } = useAddPart();
  const [chapter, setChapter] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const isChapter = place.kind === "chapter";

  const lesson = { description: description.trim(), title: title.trim() };

  const isComplete =
    lesson.title !== "" && lesson.description !== "" && (!isChapter || chapter.trim() !== "");

  function send(opens: boolean) {
    if (!isComplete || adding) {
      return;
    }

    add({
      courseId,
      message: isChapter ? t("Chapter added") : t("Lesson added"),
      onAdded: sheet.onDone,
      opens,
      part: isChapter
        ? { courseId, kind: "teamChapter", lesson, title: chapter.trim() }
        : { ...lesson, chapterId: place.chapterId, kind: "teamLesson" },
    });
  }

  return (
    <PartDrawer
      busy={adding}
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
          <Button
            disabled={!isComplete || adding}
            onClick={() => send(false)}
            size="lg"
            type="button"
            variant="outline"
          >
            {t({ description: "Has Zoonk's AI write a new lesson.", message: "Zoonk writes it" })}
            <span className="text-muted-foreground font-mono text-xs font-normal">
              {price(BRAND_PRICES.newLessonAi)}
            </span>
          </Button>
          <EnterButton busy={adding} disabled={!isComplete} size="lg" type="submit">
            {t("Write it yourself")}
          </EnterButton>
        </div>
      }
      onSubmit={() => send(true)}
      sheet={sheet}
      title={isChapter ? t("New chapter") : t("New lesson")}
    >
      {isChapter && (
        <TextField
          label={t("Chapter name")}
          maxLength={MAX_PART_TITLE}
          onChange={setChapter}
          value={chapter}
        />
      )}
      <TextField
        label={isChapter ? t("Its first lesson") : t("Lesson name")}
        maxLength={MAX_PART_TITLE}
        onChange={setTitle}
        value={title}
      />
      <TextField
        isLong
        label={t("What the lesson covers")}
        maxLength={MAX_PART_TEXT}
        onChange={setDescription}
        value={description}
      />
    </PartDrawer>
  );
}
