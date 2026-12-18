import { cn } from "@zoonk/ui/lib/utils";
import { HouseIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";

export type WorldRecordTurns = { count: number; remaining: number };

export function WorldRecordDots({ count, remaining }: WorldRecordTurns) {
  const t = useExtracted();
  const done = count - remaining;

  return (
    <>
      <span aria-hidden="true" className="flex gap-1.5">
        {Array.from({ length: count }, (_, index) => (
          <span
            className={cn("size-2.5 rounded-full", index < done ? "bg-foreground" : "bg-muted")}
            key={index}
          />
        ))}
      </span>
      <span className="sr-only">
        {t("{done} of {total}", { done: String(done), total: String(count) })}
      </span>
    </>
  );
}

export function WorldRow({
  href,
  running,
  title,
}: {
  href: string;
  running?: WorldRecordTurns;
  title: string;
}) {
  return (
    <ListRowLink href={href}>
      <ListRowLeading>
        <ListRowIcon>
          <HouseIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
      {running && (
        <ListRowTrailing>
          <WorldRecordDots {...running} />
        </ListRowTrailing>
      )}
    </ListRowLink>
  );
}
