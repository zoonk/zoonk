"use client";

import { bringCurriculumAction, previewCurriculumAction } from "@/lib/grading-actions";
import { useChange } from "@/lib/use-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { PickSheet, type ReadSheet } from "./pick-sheet";
import { type PickedColumns, SheetColumns } from "./sheet-columns";
import { SheetProblems } from "./sheet-problems";

const MAX_NAME = 80;

type Named = { key: string; name: string };

type Preview = {
  items: number;
  problems: { problem: "no-text" | "unknown-grade"; row: number; value: string }[];
  withoutSubject: number;
};

/** A school's own list in two looks: which column is which, then what it brings. */
export function BringCurriculum({
  schoolId,
  subjects,
  yearId,
}: {
  schoolId: string;
  subjects: Named[];
  yearId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const nameId = useId();
  const { change, pending } = useChange();
  const [read, setRead] = useState<ReadSheet | null>(null);
  const [name, setName] = useState("");
  const [columns, setColumns] = useState<PickedColumns>({});
  const [subject, setSubject] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);

  if (!read) {
    return (
      <PickSheet
        onRead={(next, fileName) => {
          setRead(next);
          setName(fileName.slice(0, MAX_NAME));
          setColumns(next.columns);
        }}
        schoolId={schoolId}
      />
    );
  }

  const { grade, text } = columns;

  const needsSubject =
    columns.subject === undefined || subject !== "" || (preview?.withoutSubject ?? 0) > 0;

  const sheet =
    grade === undefined || text === undefined
      ? null
      : { columns: { ...columns, grade, text }, rows: read.rows, subject: subject || undefined };

  const isReady =
    sheet !== null && name.trim() !== "" && (columns.subject !== undefined || subject !== "");

  function check() {
    if (sheet) {
      change(() => previewCurriculumAction({ sheet, yearId }), { onDone: setPreview });
    }
  }

  function save() {
    if (sheet) {
      change(() => bringCurriculumAction({ name, sheet, yearId }), {
        onDone: () => router.push("/settings/grading/curriculum"),
        why: {
          empty: t("We found nothing to bring in that file."),
          nameTaken: t("You already have one with that name."),
          noSubject: t("Say which subject it’s for."),
        },
      });
    }
  }

  const isComplete = preview !== null && preview.items > 0 && preview.withoutSubject === 0;

  return (
    <>
      <div className="max-w-column flex flex-col gap-8">
        {preview && (
          <div className="flex flex-col gap-1">
            <BigQuantity>
              {t("{count, plural, one {# thing to learn} other {# things to learn}}", {
                count: preview.items,
              })}
            </BigQuantity>
            {preview.withoutSubject > 0 && (
              <span className="flex items-center gap-1.5 text-sm font-medium">
                <CircleAlertIcon aria-hidden="true" className="text-warning size-4 shrink-0" />
                {t(
                  "{count, plural, one {# has no subject we know} other {# have no subject we know}}",
                  { count: preview.withoutSubject },
                )}
              </span>
            )}
          </div>
        )}
        <Field>
          <FieldLabel htmlFor={nameId}>
            {t({
              description: "[profile-or-buddy-name] What a person, a class or a role is called.",
              message: "Name",
            })}
          </FieldLabel>
          <Input
            autoComplete="off"
            id={nameId}
            maxLength={MAX_NAME}
            onChange={(event) => setName(event.target.value)}
            required
            value={name}
          />
        </Field>
        <SheetColumns
          columns={columns}
          headings={read.headings}
          needsSubject={needsSubject}
          onColumns={(next) => {
            setPreview(null);
            setColumns(next);
          }}
          onSubject={(next) => {
            setPreview(null);
            setSubject(next);
          }}
          subject={subject}
          subjects={subjects}
        />
        {preview && <SheetProblems problems={preview.problems} />}
      </div>
      <BottomBar>
        <BottomBarActions>
          <EnterButton
            busy={pending}
            className="w-full lg:w-auto"
            disabled={preview ? !isComplete : !isReady}
            onClick={preview ? save : check}
            size="lg"
          >
            {preview
              ? t({ description: "Saves a curriculum a school brought.", message: "Add it" })
              : t("Continue")}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
