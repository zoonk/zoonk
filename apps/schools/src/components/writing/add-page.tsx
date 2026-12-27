"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { CameraIcon } from "lucide-react";

/** For what was written on paper: a photo of the page. */
export function AddPage({
  isBusy,
  label,
  onPick,
}: {
  isBusy: boolean;
  label: string;
  onPick: (files: File[]) => void;
}) {
  return (
    <label
      className={cn(
        buttonVariants({ size: "lg", variant: "outline" }),
        "has-focus-visible:border-ring has-focus-visible:ring-ring/50 cursor-pointer self-start has-focus-visible:ring-[3px]",
      )}
    >
      {isBusy ? <Spinner aria-hidden="true" /> : <CameraIcon aria-hidden="true" />}
      {label}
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
