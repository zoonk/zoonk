"use client";

import { useGive } from "@/components/give/give";
import { useDueWords } from "@/components/given/day";
import {
  type ShelfLanguage,
  useLanguagesTitle,
  useShelfLanguages,
  useSubjectShelves,
} from "@/components/shelves";
import { useChange } from "@/components/use-change";
import { useRequestId } from "@/components/use-request-id";
import { openSubjectAction } from "@/lib/actions/course-actions";
import { getLibraryCoursePath } from "@/lib/library-paths";
import { getCoursePath } from "@/lib/training-paths";
import { CourseCover, CourseShelf } from "@zoonk/learn/_components/course-cover";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PeopleMeter } from "@zoonk/learn/_components/people-meter";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { Spinner } from "@zoonk/ui/components/spinner";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useCourseRefusals } from "../use-refusals";
import { type Going, type Trainings } from "./list-shelf";

/** What a company has already of our subjects, by the name both have. */
export type Has = { going: Going["courses"][number] | undefined; training: Trainings[number] };

function Meter({ going, today }: { going: Going["courses"][number]; today: Date }) {
  const toDay = useDueWords(today);
  const { done, dueOn, people, started } = going;

  return (
    <>
      <PeopleMeter done={done} total={people} underWay={started} />
      {dueOn && done < people && <span className="font-mono tabular-nums">{toDay(dueOn)}</span>}
    </>
  );
}

function LanguageCover({
  company,
  language: { language, name },
  mayGive,
  opens,
  today,
}: {
  company: string;
  language: ShelfLanguage;
  mayGive: boolean;
  /** Somebody came for this one, so who gets it opens at once. */
  opens: boolean;
  today: Date;
}) {
  const { press } = useGive({
    company,
    from: { what: { thing: { kind: "language", language }, title: name } },
    today,
  });

  const hasOpened = useRef(false);

  useEffect(() => {
    if (opens && mayGive && !hasOpened.current) {
      hasOpened.current = true;
      press();
    }
  });

  return (
    <CourseCover
      art={<LanguageFlag className="w-2/5" language={language} />}
      ground="learn"
      open={mayGive ? { onClick: press } : undefined}
      picture={null}
      title={name}
    />
  );
}

/** What Zoonk has for a company, all in color: what's written opens, and what isn't is named first. */
export function ZoonkShelves({
  canStart,
  company,
  has,
  mayGive,
  opensOn,
  today,
}: {
  /** Off once the company closed: nothing new starts there. */
  canStart: boolean;
  company: string;
  has: Readonly<Record<string, Has>>;
  mayGive: boolean;
  opensOn: SupportedLocale | null;
  today: Date;
}) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = useCourseRefusals();
  const shelves = useSubjectShelves();
  const languages = useShelfLanguages();
  const languagesTitle = useLanguagesTitle();
  const { change, pending } = useChange();
  const { toRequestId } = useRequestId();
  const [pressed, setPressed] = useState<string | null>(null);

  const open = (name: string) => {
    if (pending) {
      return;
    }

    setPressed(name);

    change(() => openSubjectAction(company, { name, requestId: toRequestId(name) }), {
      onReady: (found) =>
        router.push(
          "chapterId" in found
            ? getLibraryCoursePath({ chapterId: found.chapterId, company, isChapter: false })
            : getCoursePath({ company, trainingId: found.trainingId }),
        ),
      refusals,
    });
  };

  const toOpen = (name: string) => {
    const mine = has[name];

    if (mine) {
      return { href: getCoursePath({ company, trainingId: mine.training.id }) };
    }

    return canStart ? { onClick: () => open(name) } : undefined;
  };

  return (
    <>
      {shelves.map(({ id, subjects, title }) => (
        <PageSection className="gap-4" key={id}>
          <PageSectionTitle className="text-base">{title}</PageSectionTitle>
          <CourseShelf isRow size="medium">
            {subjects.map(({ name, picture }) => {
              const going = has[name]?.going;

              return (
                <CourseCover
                  ground="learn"
                  key={name}
                  mark={pending && pressed === name && <Spinner aria-label={t("Getting ready…")} />}
                  open={toOpen(name)}
                  picture={getSticker(picture)}
                  title={name}
                >
                  {going && going.people > 0 && <Meter going={going} today={today} />}
                </CourseCover>
              );
            })}
          </CourseShelf>
        </PageSection>
      ))}
      <PageSection className="gap-4">
        <PageSectionTitle className="text-base">{languagesTitle}</PageSectionTitle>
        <CourseShelf isRow size="medium">
          {languages.map((one) => (
            <LanguageCover
              company={company}
              key={one.language}
              language={one}
              mayGive={mayGive}
              opens={opensOn === one.language}
              today={today}
            />
          ))}
        </CourseShelf>
      </PageSection>
    </>
  );
}
