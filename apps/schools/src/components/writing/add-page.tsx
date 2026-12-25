"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { CameraIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** For whoever wrote on paper: a photo of the page. */
export function AddPage({ isBusy, onPick }: { isBusy: boolean; onPick: (files: File[]) => void }) {
  const t = useExtracted();

  return (
    <label
      className={cn(
        buttonVariants({ size: "lg", variant: "outline" }),
        "has-focus-visible:border-ring has-focus-visible:ring-ring/50 cursor-pointer self-start has-focus-visible:ring-[3px]",
      )}
    >
      {isBusy ? <Spinner aria-hidden="true" /> : <CameraIcon aria-hidden="true" />}
      {t({
        description: "[button] A student wrote on paper and takes a photo of the page.",
        message: "Photo of my page",
      })}
      <input
        accept="image/*"
        className="sr-only"
        disabled={isBusy}
        multiple
        onChange={({ target }) => {
          onPick([...(target.files ?? [])]);
          target.value = "";
        }}
        type="file"
      />
    </label>
  );
}
