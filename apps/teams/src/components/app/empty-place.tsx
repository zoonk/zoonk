import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { type LucideIcon } from "lucide-react";

/** A place with nothing in it yet: its mark, one sentence, and the way to fill it when there is one. */
export function EmptyPlace({
  children,
  description,
  icon: Icon,
  title,
}: {
  /** The one action. */
  children?: React.ReactNode;
  description?: React.ReactNode;
  icon: LucideIcon;
  title: string;
}) {
  return (
    <Empty className="flex-none">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{title}</h2>
        </EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {children && <EmptyContent>{children}</EmptyContent>}
    </Empty>
  );
}
