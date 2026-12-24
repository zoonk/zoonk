"use client";

import { getSchoolSubject } from "@/lib/school-subject";
import { type DayItem } from "@zoonk/core/schools/student/plan-day";
import {
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { useOpenItem } from "./use-open-item";

/** One thing to do, with its subject's color, whatever opens it. */
export function ItemRow({
  end,
  item,
  lead,
}: {
  end?: React.ReactNode;
  item: DayItem;
  /** Its mark, when it isn't its subject. */
  lead?: React.ReactNode;
}) {
  const { href, isOpening, open } = useOpenItem(item);

  const content = (
    <>
      <ListRowLeading>
        {lead ?? <SubjectGlyph subject={getSchoolSubject(item.subject.key)} />}
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{item.title}</ListRowTitle>
      </ListRowContent>
      {end && <ListRowTrailing>{end}</ListRowTrailing>}
    </>
  );

  // A test opens in class, so until then it's only a day to know about.
  if (item.kind === "test") {
    return <ListRow>{content}</ListRow>;
  }

  return href ? (
    <ListRowLink href={href}>{content}</ListRowLink>
  ) : (
    <ListRowButton aria-busy={isOpening || undefined} disabled={isOpening} onClick={open}>
      {content}
    </ListRowButton>
  );
}
