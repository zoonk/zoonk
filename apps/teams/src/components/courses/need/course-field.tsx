"use client";

import { readCarriedNeed } from "@/components/library/carried-need";
import { NeedField } from "@/components/look/need-field";
import { SOURCE_UPLOAD_ACCEPT } from "@zoonk/core/library/sources/source-limits";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useReadableFiles } from "@zoonk/learn/_components/use-readable-files";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useAskForCourse } from "./use-ask-for-course";

const FIELD_ID = "our-team-needs";

/** Enter names it as a course, and shows what's there already. It never filters the shelf, and nothing is paid for. */
export function CourseField({
  company,
  need = "",
  size,
}: {
  company: string;
  /** What they typed before there was a company to make it for. */
  need?: string;
  size?: "large";
}) {
  const t = useExtracted();
  const takeReadable = useReadableFiles();
  const { askAndWait } = useAskForCourse(company);
  const failed = useChangeSaveFailed();
  // The form resets to this as it sends, so words that don't go stay in it.
  const [held, setHeld] = useState(() => readCarriedNeed() || need);

  const send = async (data: FormData) => {
    const typed = data.get("need");
    const words = typeof typed === "string" ? typed.trim() : "";

    const files = takeReadable(
      data.getAll("files").flatMap((file) => (file instanceof File && file.size > 0 ? [file] : [])),
    );

    setHeld(words);

    if (words !== "" || files.length > 0) {
      const { error } = await safeAsync(() => askAndWait({ files, words }));

      if (error) {
        failed();
      }
    }
  };

  return (
    <NeedField
      accept={SOURCE_UPLOAD_ACCEPT}
      action={send}
      defaultValue={held}
      id={FIELD_ID}
      label={t({
        description:
          "Starts the sentence somebody finishes with what their team has to learn: “Our team needs to handle refunds”, “Our team needs better Excel”.",
        message: "Our team needs",
      })}
      placeholder={t({
        description:
          "The empty box's example on a company's Courses page, after “Our team needs”. It has about 24 letters of room on a phone.",
        message: "to handle refunds…",
      })}
      size={size}
    />
  );
}
