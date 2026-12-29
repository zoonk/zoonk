"use client";

import { Button } from "@zoonk/ui/components/button";
import { EllipsisIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";

/** The bare "…" itself, for a screen whose menu loads with its first press. */
export function TaskHeaderMenuButton({
  label,
  ...props
}: Omit<ComponentProps<typeof Button>, "children"> & { label?: string }) {
  const t = useExtracted();

  return (
    <Button className="shrink-0" edge="end" size="icon-bar" variant="ghost" {...props}>
      <EllipsisIcon aria-hidden="true" />
      <span className="sr-only">{label ?? t("Screen options")}</span>
    </Button>
  );
}
