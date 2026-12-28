import { getSchoolSubject } from "@/lib/school-subject";
import {
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { ItemLine } from "@zoonk/learn/questions/item-text";

/** One lesson of a teacher's: which class or subject, and what it's about under it. */
export function LessonRow({
  children,
  href,
  lead,
  name,
  subjectKey,
  title,
}: {
  /** What's at its end. */
  children?: React.ReactNode;
  href: string;
  /** Its time, before everything else. */
  lead?: React.ReactNode;
  name: string;
  subjectKey: string | null;
  title: string | null;
}) {
  return (
    <ListRowLink href={href}>
      {lead}
      <ListRowLeading>
        <SubjectGlyph subject={getSchoolSubject(subjectKey)} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
        {title && (
          <ListRowDescription className="line-clamp-2">
            <ItemLine text={title} />
          </ListRowDescription>
        )}
      </ListRowContent>
      <ListRowTrailing className="shrink-0">{children}</ListRowTrailing>
    </ListRowLink>
  );
}
