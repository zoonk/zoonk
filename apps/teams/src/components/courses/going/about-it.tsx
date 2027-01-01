"use client";

import { useCompany } from "@/components/app/company-context";
import { useDayWords } from "@/components/given/day";
import { useLanguageName } from "@/components/given/given-title";
import { toFacePerson } from "@/components/look/to-face-person";
import { HardSubjects, Helped, Said } from "@/components/results/progress";
import {
  getDocumentPath,
  getLanguagesPath,
  getNotePath,
  getTaughtPath,
} from "@/lib/training-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { FileTextIcon, GlobeIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { type SeenTraining } from "../seen-training";
import { EverybodySheet } from "./everybody-sheet";
import { type SeenProgress } from "./seen-progress";

const FACE_SIZE = 22;

/** Somebody's note about it, with their words and where they said it. */
export type Note = { from: string | null; id: string; lesson: string | null; words: string };

type Opens = { href: string } | { onClick: () => void };

function AboutRow({
  children,
  name,
  open,
}: {
  children: React.ReactNode;
  name: string;
  open?: Opens;
}) {
  const row = (
    <>
      <span className="text-muted-foreground shrink-0">{name}</span>
      <span className="flex min-w-0 items-center justify-end gap-2 text-end font-medium wrap-anywhere">
        {children}
      </span>
    </>
  );

  const look =
    "flex min-h-11 w-full items-center justify-between gap-4 py-2.5 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 rounded-sm";

  return (
    <li className="border-b last:border-b-0">
      {!open && <span className={look}>{row}</span>}
      {open && "href" in open && (
        <LearnLink className={`${look} underline-offset-4 hover:underline`} href={open.href}>
          {row}
        </LearnLink>
      )}
      {open && "onClick" in open && (
        <button
          className={`${look} underline-offset-4 hover:underline`}
          onClick={open.onClick}
          type="button"
        >
          {row}
        </button>
      )}
    </li>
  );
}

function NoteRow({ company, note: { from, id, lesson, words } }: { company: string; note: Note }) {
  return (
    <ListRowLink href={getNotePath({ company, noteId: id })}>
      <ListRowContent>
        <ListRowTitle className="line-clamp-3">{words}</ListRowTitle>
        <ListRowDescription>{[from, lesson].filter(Boolean).join(" · ")}</ListRowDescription>
      </ListRowContent>
    </ListRowLink>
  );
}

function WhatsHard({
  action,
  hard,
  onClose,
}: Pick<SeenProgress, "hard"> & { action?: React.ReactNode; onClose: () => void }) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description:
                "Title over the subjects most people who took a course get wrong at first.",
              message: "What’s hard",
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2 pb-6">
          <HardSubjects action={action} hard={hard} />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

/** Where it came from and the languages it's in, for whoever writes. */
function MakingRows({ company, making }: { company: string; making: SeenTraining }) {
  const t = useExtracted();
  const format = useFormatter();
  const nameOf = useLanguageName();
  const { documents, editions, id: trainingId, isOwn } = making;
  const [document] = documents;
  const Icon = document?.isFile ? FileTextIcon : GlobeIcon;

  return (
    <>
      {document && (
        <AboutRow
          name={t({
            description: "Beside the document a course was written from.",
            message: "From",
          })}
          open={{ href: getDocumentPath({ company, documentId: document.id }) }}
        >
          <Icon aria-hidden="true" className="size-4 shrink-0" />
          {document.title}
        </AboutRow>
      )}
      {editions.length > 0 && isOwn && (
        <AboutRow
          name={t({
            description: "[language-list] Title over the languages a course is in.",
            id: "languageList",
            message: "Languages",
          })}
          open={{ href: getLanguagesPath({ company, trainingId }) }}
        >
          {format.list(editions.map(({ language }) => nameOf(language)))}
        </AboutRow>
      )}
    </>
  );
}

function PeopleSaid({
  company,
  helped,
  notes,
  onClose,
  said,
}: Pick<SeenProgress, "helped" | "said"> & {
  company: string;
  notes: readonly Note[];
  onClose: () => void;
}) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description:
                "Title over what people wrote about a course: what's wrong and what would help.",
              message: "People said",
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-7 pt-2 pb-6">
          {notes.length > 0 && (
            <ListGroup>
              {notes.map((note) => (
                <NoteRow company={company} key={note.id} note={note} />
              ))}
            </ListGroup>
          )}
          <Said said={said} />
          <Helped helped={helped} />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

/** Everything about a course that isn't who has it, each one press away. */
export function AboutIt({
  company,
  hardAction,
  making,
  notes,
  seen,
}: {
  company: string;
  /** Explains the hardest subject better, for whoever may change the course. */
  hardAction?: React.ReactNode;
  /** Null for whoever leads people and writes nothing. */
  making: SeenTraining | null;
  notes: readonly Note[];
  seen: SeenProgress;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const { canTeach, hard, helped, keeper, news, said, today, trainingId } = seen;
  const toDay = useDayWords(today);
  const isClosed = useCompany()?.current.isClosed === true;
  const [opened, setOpened] = useState<"hard" | "news" | "said" | null>(null);
  const close = () => setOpened(null);
  const count = said.length + notes.length;
  const ofCourse = { company, trainingId };

  const knows = t({
    description: "Title over who read what changed in a course.",
    message: "Who knows what changed",
  });

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description:
            "Title over facts about a course: who keeps it right, its document, its languages.",
          message: "About it",
        })}
      </PageSectionTitle>
      <ul className="flex flex-col">
        {keeper && (
          <AboutRow
            name={t({
              description: "Beside the name of whoever makes sure a course stays true.",
              message: "Keeps it right",
            })}
          >
            <PersonFace isNamed person={toFacePerson(keeper)} size={FACE_SIZE} />
            {keeper.name}
          </AboutRow>
        )}
        {making && <MakingRows company={company} making={making} />}
        {(count > 0 || helped) && (
          <AboutRow
            name={t({
              description:
                "Title over what people wrote about a course: what's wrong and what would help.",
              message: "People said",
            })}
            open={{ onClick: () => setOpened("said") }}
          >
            <span className="font-mono tabular-nums">{count > 0 ? format.number(count) : "…"}</span>
          </AboutRow>
        )}
        {hard.length > 0 && (
          <AboutRow
            name={t({
              description:
                "Title over the subjects most people who took a course get wrong at first.",
              message: "What’s hard",
            })}
            open={{ onClick: () => setOpened("hard") }}
          >
            {hard[0]}
          </AboutRow>
        )}
        {news && (
          <AboutRow
            name={t({
              description:
                "Beside how many people know what changed in a course. {day} is when they were told, such as “Dec 12”.",
              message: "{day} change",
              values: { day: toDay(news.on) },
            })}
            open={{ onClick: () => setOpened("news") }}
          >
            {t({
              description:
                "How many people read what changed in a course they took: “3 of 4 know it”.",
              message: "{done, number} of {people, number} know it",
              values: { done: news.done, people: news.people },
            })}
          </AboutRow>
        )}
        {canTeach && !isClosed && (
          <AboutRow
            name={t({
              description: "Beside a link that records a course somebody taught in a room.",
              message: "Taught in person",
            })}
            open={{ href: getTaughtPath(ofCourse) }}
          >
            {t({
              description:
                "[navigation-action] Opens the page where somebody records a training a person taught in a room: the day, the place and who was there.",
              message: "Record a class",
            })}
          </AboutRow>
        )}
      </ul>
      {opened === "said" && (
        <PeopleSaid company={company} helped={helped} notes={notes} onClose={close} said={said} />
      )}
      {opened === "hard" && <WhatsHard action={hardAction} hard={hard} onClose={close} />}
      {opened === "news" && (
        <EverybodySheet about="news" onClose={close} title={knows} today={today} {...ofCourse} />
      )}
    </PageSection>
  );
}
