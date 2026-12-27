"use client";

import { fixKeyAction, tellOfficeAction } from "@/lib/tests/test-actions";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { useExtracted } from "next-intl";
import { KeySheet } from "./key-sheet";

/**
 * A key that was wrong. The teacher who made the test gives everyone the point, whoever's sheet is read later too.
 * One that many classes take has one key for all of them, so its office hears which is right.
 */
export function FixKeySheet({
  assignmentId,
  isKept,
  onClose,
  question,
}: {
  assignmentId: string;
  /** Its key is its office's to put right. */
  isKept: boolean;
  onClose: () => void;
  question: TestPage["questions"][number];
}) {
  const t = useExtracted();
  const about = { assignmentId, questionId: question.id };

  return (
    <KeySheet
      action={
        isKept
          ? t({
              description:
                "[button] Tells whoever made a test for many schools which answer is right.",
              message: "Tell them",
            })
          : t("Give everyone the point")
      }
      isNews={isKept}
      onClose={onClose}
      question={question}
      send={({ right, why }) =>
        isKept ? tellOfficeAction({ ...about, right }) : fixKeyAction({ ...about, right, why })
      }
    />
  );
}
