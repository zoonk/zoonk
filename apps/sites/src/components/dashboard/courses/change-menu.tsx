import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowDownIcon, ArrowUpIcon, EllipsisIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export type Moves = {
  /** Left out for the last of its list, as `onUp` is for the first. */
  onDown?: () => void;
  onUp?: () => void;
};

/** One place up or down its list, for who doesn't drag. Nothing for the only one of its list. */
export function MoveItems({ onDown, onUp }: Moves) {
  const t = useExtracted();

  return (
    (onUp || onDown) && (
      <>
        <DropdownMenuItem disabled={!onUp} onClick={onUp}>
          <ArrowUpIcon aria-hidden="true" />
          {t("Move up")}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!onDown} onClick={onDown}>
          <ArrowDownIcon aria-hidden="true" />
          {t("Move down")}
        </DropdownMenuItem>
      </>
    )
  );
}

/** What can be done to a course, a topic or part of a course, behind the "…" that ends its row. */
export function ChangeMenu({
  children,
  className,
  label,
}: {
  children: React.ReactNode;
  className?: string;
  label: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={label}
            className={cn("shrink-0", className)}
            edge="end"
            size="icon"
            variant="ghost"
          >
            <EllipsisIcon aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-56">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
