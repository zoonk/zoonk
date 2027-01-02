import {
  ListRow,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { cn } from "@zoonk/ui/lib/utils";
import { type LucideIcon } from "lucide-react";

/** One thing of Settings or of a bill: its icon, its name and what it is now. What a press risks is said at the press. */
export function ValueRow({
  children,
  className,
  control,
  icon: Icon,
  isStrong = false,
  name,
  open,
}: {
  /** What it is now. Left out while nobody said. */
  children?: React.ReactNode;
  className?: string;
  /** What's pressed on it, such as a switch: always at its end, while what it is now can go under its name. */
  control?: React.ReactNode;
  icon?: LucideIcon;
  /** What the row is there to say, such as an amount. */
  isStrong?: boolean;
  name: React.ReactNode;
  open?: { href: string } | { onClick: () => void; pending?: boolean };
}) {
  const row = (
    <>
      {Icon && (
        <ListRowIcon>
          <Icon aria-hidden="true" />
        </ListRowIcon>
      )}
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{name}</ListRowTitle>
        </ListRowContent>
        {children && (
          <ListRowTrailing className={cn(isStrong && "text-foreground", className)}>
            {children}
          </ListRowTrailing>
        )}
      </ListRowBody>
      {control && <span className="flex shrink-0 self-center">{control}</span>}
    </>
  );

  if (open && "href" in open) {
    return <ListRowLink href={open.href}>{row}</ListRowLink>;
  }

  return open ? (
    <ListRowButton aria-busy={open.pending || undefined} onClick={open.onClick}>
      {row}
    </ListRowButton>
  ) : (
    <ListRow>{row}</ListRow>
  );
}
