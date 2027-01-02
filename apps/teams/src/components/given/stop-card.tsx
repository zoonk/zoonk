import { PracticeFace } from "@/components/look/practice-face";
import { type DrawnPerson } from "@zoonk/core/teams/pictures/drawn-person";
import { PictureCard } from "@zoonk/learn/_components/picture-card";

/** One part of a course on its own page: a lesson by its picture, a conversation by whom it's with. */
export function StopCard({
  href,
  who,
  ...card
}: Pick<React.ComponentProps<typeof PictureCard>, "picture" | "state" | "title"> & {
  href: string;
  who?: DrawnPerson | null;
}) {
  return (
    <PictureCard
      art={who && <PracticeFace person={who} size="88cqw" />}
      ground={who ? "conversation" : undefined}
      open={{ href }}
      {...card}
    />
  );
}
