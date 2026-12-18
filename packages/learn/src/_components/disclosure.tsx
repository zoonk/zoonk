"use client";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { cn } from "@zoonk/ui/lib/utils";
import { SpokenMath } from "../rich-text/spoken-math";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "./list-group";

export function Disclosure({
  aside,
  busy = false,
  children,
  className,
  defaultOpen = false,
  description,
  icon,
  onOpenChange,
  open,
  ref,
  title,
}: {
  aside?: React.ReactNode;
  busy?: boolean;
  children: React.ReactNode;
  className?: string;
  defaultOpen?: boolean;
  description?: React.ReactNode;
  icon: React.ReactNode;
  onOpenChange?: (open: boolean) => void;
  open?: boolean;
  ref?: React.Ref<HTMLDivElement>;
  title: string;
}) {
  return (
    <Collapsible
      className={className}
      data-slot="disclosure"
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
      open={open}
      ref={ref}
    >
      <CollapsibleTrigger
        aria-busy={busy || undefined}
        className={cn(LIST_ROW_INTERACTIVE_CLASS, "group/busy aria-busy:cursor-progress")}
      >
        <ListRowLeading>{icon}</ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle>{title}</ListRowTitle>
            {description && (
              <ListRowDescription>
                <SpokenMath>{description}</SpokenMath>
              </ListRowDescription>
            )}
          </ListRowContent>
          {aside !== undefined && <ListRowTrailing>{aside}</ListRowTrailing>}
        </ListRowBody>
        <FoldChevron />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="flex flex-col gap-5 pt-1 pb-4 in-data-[list=panel]:px-4">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  );
}
