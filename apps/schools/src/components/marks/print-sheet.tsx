"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState } from "react";

const MISSING_HEADER = "x-zoonk-missing";

export type PrintChoice = {
  /** The classes in the file, or null for what's on the page. */
  classIds: readonly string[] | null;
  label: string;
};

async function savePdf({ name, url }: { name: string; url: string }): Promise<string> {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`The papers answered ${response.status}`);
  }

  const file = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = file;
  link.download = name;
  link.click();
  URL.revokeObjectURL(file);

  return decodeURIComponent(response.headers.get(MISSING_HEADER) ?? "");
}

function splitClasses(classIds: readonly string[], most = classIds.length): string[][] {
  return Array.from({ length: Math.ceil(classIds.length / most) }, (_, index) =>
    classIds.slice(index * most, (index + 1) * most),
  );
}

/** What's on the page in the browser's own window, or a class or the whole school as one file for the printer. */
export function PrintSheet({
  choices,
  classesAFile,
  firstChoice = 0,
  onClose,
  path,
  termKey,
}: {
  choices: readonly PrintChoice[];
  /** More than these come as several files, one after another. All in one when it's left out. */
  classesAFile?: number;
  /** Its place among them. */
  firstChoice?: number;
  onClose: () => void;
  /** What makes the file. */
  path: `/api/${string}`;
  /** Empty for the whole year. */
  termKey: string;
}) {
  const t = useExtracted();
  const [picked, setPicked] = useState(String(firstChoice));
  const [sides, setSides] = useState<"1" | "2">("1");
  const [isMaking, setIsMaking] = useState(false);
  const choice = choices[Number(picked)];

  const print = async () => {
    if (!choice?.classIds) {
      // The paper on the page is the one thing the print window takes.
      globalThis.print();
      onClose();
      return;
    }

    setIsMaking(true);

    const files = splitClasses(choice.classIds, classesAFile);

    const { data: missing } = await safeAsync(() =>
      files.reduce<Promise<string[]>>(async (earlier, classIds, index) => {
        const before = await earlier;

        const query = new URLSearchParams([
          ...classIds.map((id): [string, string] => ["class", id]),
          ["sides", sides],
          ...(termKey ? [["term", termKey] as [string, string]] : []),
        ]);

        const left = await savePdf({
          name: `${choice.label}${files.length > 1 ? ` ${index + 1}` : ""}.pdf`,
          url: `${path}?${query.toString()}`,
        });

        return left ? [...before, left] : before;
      }, Promise.resolve([])),
    );

    setIsMaking(false);

    if (missing === null) {
      showErrorToast(t("The file wasn’t made. Try again."));
      return;
    }

    onClose();

    if (missing.length > 0) {
      showErrorToast(
        t({
          description: "Names of students whose report card couldn't be drawn, out of a class.",
          message: "Not in the file: {names}. Print them one by one.",
          values: { names: missing.join(", ") },
        }),
      );
    }
  };

  return (
    <FormSheet
      action={t({ description: "Prints report cards.", message: "Print" })}
      busy={isMaking}
      onClose={onClose}
      onSubmit={() => void print()}
      title={t({ description: "Prints report cards.", message: "Print" })}
    >
      <ChoiceRows
        choices={choices.map(({ label }, index) => ({ label, value: String(index) }))}
        label={t({ description: "Whose report cards are printed.", message: "Whose?" })}
        onChange={setPicked}
        value={picked}
      />
      {choice?.classIds && (
        <ChoiceRows
          choices={[
            {
              label: t({
                description: "How a printer uses paper: one side of each sheet.",
                message: "One side of the paper",
              }),
              value: "1",
            },
            {
              label: t({
                description: "How a printer uses paper: both sides of each sheet.",
                message: "Both sides",
              }),
              value: "2",
            },
          ]}
          label={t("Your printer prints on")}
          onChange={setSides}
          value={sides}
        />
      )}
    </FormSheet>
  );
}
