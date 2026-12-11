import { ListRowContent, ListRowDescription, ListRowTitle } from "../_components/list-group";

/** A lesson in a list: its title, with its chapter under it, on every tab that lists lessons. */
export function LessonRowText({
  chapterTitle,
  title,
}: {
  chapterTitle: string | null;
  title: string;
}) {
  return (
    <ListRowContent>
      <ListRowTitle>{title}</ListRowTitle>
      {chapterTitle && <ListRowDescription>{chapterTitle}</ListRowDescription>}
    </ListRowContent>
  );
}
