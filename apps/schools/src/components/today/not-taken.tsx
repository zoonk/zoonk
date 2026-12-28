"use client";

import { getRollPath } from "@/lib/school-paths";
import { type SchoolDay } from "@zoonk/core/schools/today/see-school-day";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { ClipboardListIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useNow } from "./use-now";

/** Each class that's late with its attendance, with whose it is to ask. */
export function NotTaken({ day: { asOf, classes, day, today } }: { day: SchoolDay }) {
  const t = useExtracted();
  const now = useNow(asOf);

  const late = (day === today ? classes : []).flatMap(({ id, name, untaken }) => {
    const first = untaken.find(({ lateAt }) => Date.parse(lateAt) <= now);
    return first ? [{ ...first, classId: id, className: name }] : [];
  });

  if (late.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("No class is late with attendance")}</p>;
  }

  return (
    <ListGroup>
      {late.map(({ classId, className, slot, teacher }) => (
        <ListRowLink href={getRollPath({ classId, day: today, slot })} key={classId}>
          <ListRowIcon>
            <ClipboardListIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{className}</ListRowTitle>
            {teacher && <ListRowDescription>{teacher}</ListRowDescription>}
          </ListRowContent>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}
