"use client";

import { Button } from "@zoonk/ui/components/button";
import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { cn } from "@zoonk/ui/lib/utils";
import { type ComponentProps } from "react";

/** The bar for one short line, such as a website: a page's one action, white on every field. */
export function SiteBar({ className, ...props }: ComponentProps<"form">) {
  return (
    <div className="st-bar">
      <form className={cn("st-bar-form", className)} {...props} />
    </div>
  );
}

/** Its words read on into the field: "Our website is", then what the visitor types. */
export function SiteBarField({
  id,
  label,
  ...props
}: ComponentProps<"input"> & { id: string; label: string }) {
  const kept = useKeptTyping(props);

  return (
    <div className="st-bar-say">
      <label className="st-bar-label" htmlFor={id}>
        {label}
      </label>
      <div className="st-bar-words">
        <input autoComplete="off" id={id} {...props} {...kept} />
      </div>
    </div>
  );
}

export function SiteBarSubmit({ className, ...props }: ComponentProps<typeof Button>) {
  return <Button className={cn("st-bar-go", className)} type="submit" {...props} />;
}
