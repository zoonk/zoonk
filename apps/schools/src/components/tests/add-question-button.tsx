"use client";

import { Button } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Beside a title, the words are for a screen that has room for them. */
export function AddQuestionButton({ onClick }: { onClick: () => void }) {
  const t = useExtracted();

  return (
    <Button onClick={onClick} size="lg" variant="outline">
      <PlusIcon aria-hidden="true" />
      <span className="max-sm:sr-only">
        {t({
          description: "[test-question] Puts one more question in a test.",
          id: "addTestQuestion",
          message: "Add a question",
        })}
      </span>
    </Button>
  );
}
