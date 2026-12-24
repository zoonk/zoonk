"use client";

import { type Sorted } from "@zoonk/core/teams/trainings/sort-need";
import {
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  BookOpenIcon,
  FileTextIcon,
  LanguagesIcon,
  ListChecksIcon,
  type LucideIcon,
  MessagesSquareIcon,
  PenLineIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { WayAction } from "./way-action";

type Way = Sorted["way"];

const ICONS: Record<Way, LucideIcon> = {
  conversation: MessagesSquareIcon,
  language: LanguagesIcon,
  law: ShieldCheckIcon,
  library: BookOpenIcon,
  own: PenLineIcon,
  talk: ListChecksIcon,
};

type ChosenProps = Omit<React.ComponentProps<typeof WayAction>, "way"> & {
  fileNames: readonly string[];
};

/** What each way is called, and what it is in this case. */
function useWayWords({ fileNames, sorted }: Pick<ChosenProps, "fileNames" | "sorted">) {
  const t = useExtracted();
  const locale = useAppLocale();

  return function toWords(way: Way): { description: string | null; title: string } {
    switch (way) {
      case "law":
        return {
          description: t({
            description: "Under a course's name: it exists because a law asks companies for it.",
            message: "A law asks for this one, and it’s ready",
          }),
          title: sorted.law?.title ?? "",
        };
      case "language":
        return {
          description: t({
            description: "Under a language: how people at a company learn it.",
            message: "Each person learns it on their own Zoonk",
          }),
          title: sorted.language
            ? (new Intl.DisplayNames(locale, { type: "language" }).of(sorted.language) ?? "")
            : "",
        };
      case "conversation":
        return {
          description: t({
            description: "Under a conversation: people practice it by phone or chat.",
            message: "A conversation to practice before the real one",
          }),
          title: sorted.title,
        };
      case "library":
        return {
          description: t({
            description: "Under a course's name: Zoonk already has it.",
            message: "Zoonk has it already",
          }),
          title: sorted.chapters[0]?.course.title ?? "",
        };
      case "own":
        return {
          description:
            fileNames.length > 0
              ? t({
                  description: "Under a new course's name. {files} names what it's written from.",
                  message: "A course of your own, from {files}",
                  values: {
                    files: new Intl.ListFormat(locale, { type: "conjunction" }).format(fileNames),
                  },
                })
              : t({
                  description:
                    "Under a new course's name, when the company added no file. Its lessons read what the official pages say.",
                  message: "A course of your own, from official sources",
                }),
          title: sorted.title,
        };
      case "talk":
        return {
          description: t({
            description:
              "Shown when what somebody typed isn't something a course fixes, such as a rule nobody wrote down.",
            message: "This may be a checklist or a talk, more than a course",
          }),
          title: sorted.title,
        };
      default:
        return way satisfies never;
    }
  };
}

/** The chapters of ours it would take, with how many lessons each has. */
function LibraryChapters({ chapters }: Pick<Sorted, "chapters">) {
  const t = useExtracted();

  return (
    <ListGroup as="ul">
      {chapters.map(({ id, lessons, title }) => (
        <li key={id}>
          <ListRow>
            <ListRowIcon>
              <BookOpenIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>
              {t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons.length })}
            </ListRowTrailing>
          </ListRow>
        </li>
      ))}
    </ListGroup>
  );
}

/** What the box chose, whole, and the other ways. Nothing is written before the press under it. */
export function ChosenWay({ fileNames, ...props }: ChosenProps) {
  const t = useExtracted();
  const { sorted } = props;
  const [way, setWay] = useState<Way>(sorted.way);
  const toWords = useWayWords({ fileNames, sorted });

  const others = [
    ...(sorted.way === way ? [] : [sorted.way]),
    ...(way === "own" || sorted.way === "own" ? [] : (["own"] as const)),
  ];

  const Icon = ICONS[way];
  const { description, title } = toWords(way);

  return (
    <>
      <PageSection aria-live="polite">
        <ListGroup>
          <ListRow>
            <ListRowIcon>
              <Icon />
            </ListRowIcon>
            <ListRowContent className="py-2.5">
              <ListRowTitle className="text-base">{title}</ListRowTitle>
              {description && <ListRowDescription>{description}</ListRowDescription>}
            </ListRowContent>
          </ListRow>
        </ListGroup>
        {way === "library" && <LibraryChapters chapters={sorted.chapters} />}
      </PageSection>
      {others.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description: "Title over the other ways to teach a team what somebody typed.",
              message: "Or",
            })}
          </PageSectionTitle>
          <ListGroup>
            {others.map((other) => {
              const OtherIcon =
                other === "own" && fileNames.length > 0 ? FileTextIcon : ICONS[other];

              return (
                <ListRowButton key={other} onClick={() => setWay(other)}>
                  <ListRowIcon>
                    <OtherIcon />
                  </ListRowIcon>
                  <ListRowContent>
                    <ListRowTitle>
                      {other === "own" ? t("Write a course of your own") : toWords(other).title}
                    </ListRowTitle>
                  </ListRowContent>
                </ListRowButton>
              );
            })}
          </ListGroup>
        </PageSection>
      )}
      <WayAction {...props} way={way} />
    </>
  );
}
