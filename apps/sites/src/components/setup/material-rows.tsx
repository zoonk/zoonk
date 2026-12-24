"use client";

import {
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { cn } from "@zoonk/ui/lib/utils";
import { type LucideIcon } from "lucide-react";

const TILE_CLASS = "flex size-10 shrink-0 items-center justify-center rounded-xl [&>svg]:size-5";

type RowProps = {
  /** The row's own state or way to add, at its end. */
  children?: React.ReactNode;
  icon: LucideIcon;
  line?: string | null;
  title: string;
};

function RowWords({ line, title }: Pick<RowProps, "line" | "title">) {
  return (
    <ListRowContent className="py-0">
      <ListRowTitle className="text-base wrap-anywhere">{title}</ListRowTitle>
      {line && <ListRowDescription className="text-sm text-pretty">{line}</ListRowDescription>}
    </ListRowContent>
  );
}

/** Something we read, or are reading. It opens what can be done about it. */
export function SourceRow({
  children,
  icon: Icon,
  onPress,
  ...words
}: RowProps & { onPress?: () => void }) {
  const row = (
    <>
      <span aria-hidden="true" className={cn(TILE_CLASS, "bg-muted")}>
        <Icon />
      </span>
      <RowWords {...words} />
      <span className="flex w-10 shrink-0 items-center justify-center">{children}</span>
    </>
  );

  return onPress ? (
    <ListRowButton chevron={false} className="items-center gap-3.5 py-3" onClick={onPress}>
      {row}
    </ListRowButton>
  ) : (
    <ListRow className="items-center gap-3.5 py-3">{row}</ListRow>
  );
}

/** Something we could still read, drawn as the empty place it would take. */
export function AddRow({ children, icon: Icon, ...words }: RowProps) {
  return (
    <ListRow className="items-center gap-3.5 py-3">
      <span
        aria-hidden="true"
        className={cn(TILE_CLASS, "border-input text-muted-foreground border border-dashed")}
      >
        <Icon />
      </span>
      <RowWords {...words} />
      {children}
    </ListRow>
  );
}
