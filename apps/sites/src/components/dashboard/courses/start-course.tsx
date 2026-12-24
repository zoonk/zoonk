"use client";

import { TextField } from "@zoonk/editor/changes/text-field";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { Toggle } from "@zoonk/ui/components/toggle";
import { LockIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { MAX_PART_TEXT, MAX_PART_TITLE, PartDrawer } from "./part-drawer";
import { useAddPart } from "./use-add-part";

function StartCourseForm({ onClose }: { onClose: () => void }) {
  const t = useExtracted();
  const language = useAppLocale();
  const { add, adding } = useAddPart();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [lesson, setLesson] = useState("");
  const [teamOnly, setTeamOnly] = useState(false);

  const words = { description: description.trim(), lesson: lesson.trim(), title: title.trim() };

  const isComplete = Object.values(words).every((entry) => entry !== "");

  return (
    <PartDrawer
      busy={adding}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <Toggle disabled={adding} onPressedChange={setTeamOnly} pressed={teamOnly}>
            <LockIcon aria-hidden="true" />
            {t({
              description: "A switch: only the company's own people can open the new course.",
              message: "Team only",
            })}
          </Toggle>
          <EnterButton busy={adding} disabled={!isComplete} size="lg" type="submit">
            {t("Start writing")}
          </EnterButton>
        </div>
      }
      onClose={onClose}
      onSubmit={() => {
        if (isComplete && !adding) {
          add({
            message: t("Course added"),
            onAdded: () => null,
            opens: true,
            part: { ...words, audience: teamOnly ? "team" : "public", kind: "course", language },
          });
        }
      }}
      title={t("New course")}
    >
      <TextField
        label={t("Course name")}
        maxLength={MAX_PART_TITLE}
        onChange={setTitle}
        value={title}
      />
      <TextField
        isLong
        label={t("What people will be able to do")}
        maxLength={MAX_PART_TEXT}
        onChange={setDescription}
        value={description}
      />
      <TextField
        label={t("Its first lesson")}
        maxLength={MAX_PART_TITLE}
        onChange={setLesson}
        value={lesson}
      />
    </PartDrawer>
  );
}

/** The quietest way to a new course: its first lesson opens empty, to write by hand. */
export function StartCourseRow() {
  const t = useExtracted();
  const [open, setOpen] = useState(false);

  return (
    <>
      <ListRowButton chevron onClick={() => setOpen(true)}>
        <ListRowIcon>
          <PencilIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Write it yourself")}</ListRowTitle>
        </ListRowContent>
      </ListRowButton>
      {open && <StartCourseForm onClose={() => setOpen(false)} />}
    </>
  );
}

/** The same, as an answer to who writes the first course. */
export function StartCourseButton() {
  const t = useExtracted();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setOpen(true)} variant="ghost">
        {t({
          description:
            "An answer to “Who writes your first course?”, beside “Zoonk” and “Your own AI”: the person reading writes it by hand.",
          message: "You",
        })}
      </Button>
      {open && <StartCourseForm onClose={() => setOpen(false)} />}
    </>
  );
}
