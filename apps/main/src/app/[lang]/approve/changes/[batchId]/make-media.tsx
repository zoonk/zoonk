"use client";

import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { makeMediaAction } from "./make-media-action";

/**
 * Says yes to making what a tool's proposal needs. It spends, but publishes nothing: the passkey
 * comes after, on what was made.
 */
export function MakeMedia({
  count,
  isMain,
  onlyPictures,
  target,
}: {
  count: number;
  /** Nothing else on the page can be approved yet. */
  isMain: boolean;
  onlyPictures: boolean;
  target: { batchId: string; organizationId: string };
}) {
  const t = useExtracted("approve");
  const [isPending, startTransition] = useTransition();
  const [isFailed, setIsFailed] = useState(false);

  const make = () => {
    setIsFailed(false);

    startTransition(async () => {
      const { data } = await safeAsync(() => makeMediaAction(target));
      setIsFailed(data?.status !== "started");
    });
  };

  return (
    <div className="flex flex-col gap-2">
      {isFailed && (
        <p className="text-destructive-text text-sm" role="alert">
          {t("That didn’t work. Try again.")}
        </p>
      )}
      <Button
        busy={isPending}
        onClick={make}
        size="lg"
        type="button"
        variant={isMain ? "default" : "outline"}
      >
        {onlyPictures
          ? t("{count, plural, one {Make the picture} other {Make the pictures}}", { count })
          : t("Make them")}
      </Button>
    </div>
  );
}
