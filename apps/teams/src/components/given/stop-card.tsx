import { PracticeArt } from "@/components/home/practice-art";
import { type PracticePerson } from "@zoonk/core/teams/pictures/read-practice-person";
import { PictureCard } from "@zoonk/learn/_components/picture-card";

/** One part of a course on its own page: a lesson by its picture, a conversation by whom it's with. */
export function StopCard({
  href,
  who,
  ...card
}: Pick<React.ComponentProps<typeof PictureCard>, "picture" | "state" | "title"> & {
  href: string;
  who?: PracticePerson | null;
}) {
  return (
    <PictureCard
      art={who && <PracticeArt size="88cqw" who={who} />}
      ground={who ? "conversation" : undefined}
      open={{ href }}
      {...card}
    />
  );
}
