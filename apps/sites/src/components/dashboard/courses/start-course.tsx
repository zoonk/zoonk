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
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { RadioGroup, RadioGroupItem, RadioGroupOption } from "@zoonk/ui/components/radio-group";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Fragment, useState } from "react";
import { NamePart } from "./name-part";
import { MAX_PART_TEXT, MAX_PART_TITLE, PartDrawer } from "./part-drawer";
import { useAddPart } from "./use-add-part";
import { type SheetState, useSheets } from "./use-sheets";

function StartTeamCourseForm({ sheet }: { sheet: SheetState }) {
  const t = useExtracted();
  const language = useAppLocale();
  const { add, adding } = useAddPart();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [lesson, setLesson] = useState("");

  const words = { description: description.trim(), lesson: lesson.trim(), title: title.trim() };

  const isComplete = Object.values(words).every((entry) => entry !== "");

  return (
    <PartDrawer
      busy={adding}
      footer={
        <EnterButton busy={adding} disabled={!isComplete} size="lg" type="submit">
          {t("Start writing")}
        </EnterButton>
      }
      onSubmit={() => {
        if (isComplete && !adding) {
          add({
            message: t("Course added"),
            onAdded: () => null,
            opens: true,
            part: { ...words, kind: "teamCourse", language },
          });
        }
      }}
      sheet={sheet}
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

function StartRow({ children }: { children: (sheet: SheetState) => React.ReactNode }) {
  const t = useExtracted();
  const { open, sheets } = useSheets();

  return (
    <>
      <ListRowButton chevron aria-haspopup="dialog" onClick={() => open({})}>
        <ListRowIcon>
          <PencilIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Write it yourself")}</ListRowTitle>
        </ListRowContent>
      </ListRowButton>
      {sheets.map(({ key, state }) => (
        <Fragment key={key}>{children(state)}</Fragment>
      ))}
    </>
  );
}

/** The quietest way to a course for the team: its first lesson opens empty, to write by hand. */
export function StartTeamCourseRow() {
  return <StartRow>{(sheet) => <StartTeamCourseForm sheet={sheet} />}</StartRow>;
}

type Product = { id: string; name: string };

function StartPageCourseForm({
  language,
  products,
  sheet,
}: {
  language: string;
  products: readonly Product[];
  sheet: SheetState;
}) {
  const t = useExtracted();
  const { add, adding } = useAddPart();
  const [productId, setProductId] = useState(products.length === 1 ? products[0]?.id : undefined);

  return (
    <NamePart
      busy={adding}
      isReady={productId !== undefined}
      label={t("Course name")}
      onSend={(title) =>
        productId &&
        add({
          onAdded: () => null,
          opens: true,
          part: {
            kind: "course",
            language: getSupportedLocaleFromLanguage(language),
            productId,
            title,
          },
        })
      }
      send={t("Continue")}
      sheet={sheet}
      title={t("New course")}
    >
      {products.length > 1 && (
        <Field>
          <FieldLabel>{t("Which product?")}</FieldLabel>
          <RadioGroup
            aria-label={t("Which product?")}
            className="divided-rows flex flex-col gap-0"
            onValueChange={(id: string) => setProductId(id)}
            value={productId ?? ""}
          >
            {products.map(({ id, name }) => (
              <RadioGroupOption
                className="flex min-h-11 cursor-pointer items-center justify-between gap-4 text-base"
                key={id}
              >
                {name}
                <RadioGroupItem value={id} />
              </RadioGroupOption>
            ))}
          </RadioGroup>
        </Field>
      )}
    </NamePart>
  );
}

/** A course for the page opens empty, and its lessons are added there. */
export function StartPageCourseRow(page: { language: string; products: readonly Product[] }) {
  return <StartRow>{(sheet) => <StartPageCourseForm {...page} sheet={sheet} />}</StartRow>;
}
