"use client";

import { publishEditAction } from "@/lib/dashboard/change-actions";
import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import { TextField } from "@zoonk/editor/changes/text-field";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { useDraft } from "../use-draft";
import { usePublish } from "../use-publish";
import { MAX_PART_TEXT, MAX_PART_TITLE, PartDrawer } from "./part-drawer";
import { type SheetState } from "./use-sheets";

/** A course, or one of its chapters or lessons, with what people read about it before they start. */
export type CoursePart = {
  description: string;
  id: string;
  model: "Chapter" | "Course" | "Lesson";
  title: string;
};

type Words = Pick<CoursePart, "description" | "title">;

function clean({ description, title }: Words): Words {
  return { description: description.trim(), title: title.trim() };
}

export function EditPart({
  isDraft = false,
  isPage = false,
  part,
  sheet,
}: {
  /** Nobody can open it yet, so its new name is only kept. */
  isDraft?: boolean;
  /** On the page a part has a name alone. */
  isPage?: boolean;
  part: CoursePart;
  sheet: SheetState;
}) {
  const t = useExtracted();
  const { publish, publishing } = usePublish();
  const saved: Words = { description: part.description, title: part.title };
  const { edit, isTheirs, keep, set, takeTheirs, was, words } = useDraft<Words>({ clean, saved });
  const isChanged = Object.keys(set).length > 0;
  const isComplete = words.title.trim() !== "" && (isPage || words.description.trim() !== "");

  const toTheirs = (field: keyof Words) =>
    isTheirs(field) && { onTake: () => takeTheirs(field), words: saved[field] };

  return (
    <PartDrawer
      busy={publishing}
      footer={
        <EnterButton busy={publishing} disabled={!isChanged || !isComplete} size="lg" type="submit">
          {isDraft
            ? t("Save")
            : t({ description: "Puts an edit live on a company's page.", message: "Publish" })}
        </EnterButton>
      }
      onSubmit={() => {
        if (isChanged && isComplete && !publishing) {
          publish({
            message: t("Updated"),
            onPublished: (kept) => {
              if (kept.length > 0) {
                keep(kept);
              } else {
                sheet.onDone();
              }
            },
            save: () => publishEditAction({ id: part.id, model: part.model, set, was }),
          });
        }
      }}
      sheet={sheet}
      title={isPage ? t("Rename") : t("Name and description")}
    >
      <TextField
        label={t({
          description: "[item-name] The name of a company or something it has.",
          id: "itemName",
          message: "Name",
        })}
        maxLength={isPage ? PAGE_LESSON_LIMITS.title : MAX_PART_TITLE}
        onChange={(title) => edit({ title })}
        theirs={toTheirs("title")}
        value={words.title}
      />
      {!isPage && (
        <TextField
          isLong
          label={t("What it covers")}
          maxLength={MAX_PART_TEXT}
          onChange={(description) => edit({ description })}
          theirs={toTheirs("description")}
          value={words.description}
        />
      )}
    </PartDrawer>
  );
}
