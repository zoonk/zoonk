"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState } from "react";

const MISSING_HEADER = "x-zoonk-missing";

type Which = "all" | "class" | "one";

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

/** One card in the browser's own window, or a class or the whole school as one file for the printer. */
export function PrintSheet({
  allClassIds,
  classId,
  className,
  name,
  onClose,
  termKey,
}: {
  allClassIds: readonly string[];
  classId: string;
  className: string;
  name: string;
  onClose: () => void;
  termKey: string;
}) {
  const t = useExtracted();
  const [which, setWhich] = useState<Which>("class");
  const [sides, setSides] = useState<"1" | "2">("1");
  const [isMaking, setIsMaking] = useState(false);

  const print = async () => {
    if (which === "one") {
      // The card on the page is the one thing the print window takes.
      globalThis.print();
      onClose();
      return;
    }

    setIsMaking(true);
    const classIds = which === "all" ? allClassIds : [classId];

    const query = new URLSearchParams([
      ...classIds.map((id): [string, string] => ["class", id]),
      ["sides", sides],
      ...(termKey ? [["term", termKey] as [string, string]] : []),
    ]);

    const { data: missing } = await safeAsync(() =>
      savePdf({
        name: `${which === "all" ? t("Whole school") : className}.pdf`,
        url: `/api/papers?${query.toString()}`,
      }),
    );

    setIsMaking(false);

    if (missing === null) {
      showErrorToast(t("The file wasn’t made. Try again."));
      return;
    }

    onClose();

    if (missing) {
      showErrorToast(
        t({
          description: "Names of students whose report card couldn't be drawn, out of a class.",
          message: "Not in the file: {names}. Print them one by one.",
          values: { names: missing },
        }),
      );
    }
  };

  return (
    <FormSheet
      action={t({ description: "[button] Prints report cards.", message: "Print" })}
      busy={isMaking}
      onClose={onClose}
      onSubmit={() => void print()}
      title={t({ description: "[button] Prints report cards.", message: "Print" })}
    >
      <ChoiceRows
        choices={[
          { label: name, value: "one" },
          { label: className, value: "class" },
          ...(allClassIds.length > 1 ? [{ label: t("Whole school"), value: "all" as const }] : []),
        ]}
        label={t({ description: "Whose report cards are printed.", message: "Whose?" })}
        onChange={setWhich}
        value={which}
      />
      {which !== "one" && (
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
