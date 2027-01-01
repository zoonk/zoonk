import { type DrawnPerson } from "@zoonk/core/teams/pictures/drawn-person";
import { CoverFaces, getCoverFaceSize } from "@zoonk/learn/_components/cover-faces";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { type Ground } from "@zoonk/learn/_components/ground";
import { type FacePerson, FaceStack, PersonFace } from "@zoonk/learn/_components/person-face";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PracticeFace } from "../look/practice-face";
import { type QueueItem } from "./queue-item";

/** Of a card's picture: a face, or as many as fit side by side. */
export const FACE_SHARE = 0.88;
const FACE = `${FACE_SHARE * 100}cqw`;
const FACES = "46cqw";
const MOST_FACES = 3;

type Drawn = Pick<QueueItem, "art" | "ground" | "subject">;

export function drawPeople(people: readonly FacePerson[], ground: Ground): Drawn {
  const [first, ...others] = people;

  return {
    art:
      first && others.length === 0 ? (
        <PersonFace isNamed person={first} size={FACE} />
      ) : (
        <FaceStack isNamed most={MOST_FACES} people={people} size={FACES} />
      ),
    subject: { drawing: <CoverFaces people={people} />, ground, kind: "drawing" },
  };
}

export function drawPractice(who: DrawnPerson): Drawn {
  return {
    art: <PracticeFace person={who} size={FACE} />,
    ground: "conversation",
    subject: {
      drawing: <PracticeFace person={who} size={getCoverFaceSize()} />,
      ground: "conversation",
      kind: "drawing",
    },
  };
}

export function drawPicture(
  picture: QueueItem["picture"] = null,
  { ground = "neutral", held = false }: { ground?: Ground; held?: boolean } = {},
): Pick<QueueItem, "picture" | "state" | "subject"> {
  return {
    picture,
    state: held ? "waiting" : "ready",
    subject: { ground, held, kind: "sticker", picture },
  };
}

export function MainLink({ children, href }: { children: string; href: string }) {
  return (
    <EnterLink href={href} size="lg">
      {children}
    </EnterLink>
  );
}

export function OtherLink({ children, href }: { children: string; href: string }) {
  return (
    <LearnLink className={buttonVariants({ size: "lg", variant: "outline" })} href={href}>
      {children}
    </LearnLink>
  );
}

/** A day, beside or under a name. */
export function DayMark({ children }: { children: React.ReactNode }) {
  return <span className="font-mono tabular-nums">{children}</span>;
}
