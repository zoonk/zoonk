"use client";

import { LANGUAGE_SKILLS } from "@zoonk/core/language/levels/skill-level-rules";
import { type PublicSkill } from "@zoonk/core/people/public/contract";
import { Readout } from "@zoonk/learn/_components/finish-readout";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useSkillName as useLanguageSkillName } from "@zoonk/learn/language/_utils/use-skill-name";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { ProjectPicture } from "@zoonk/ui/patterns/person-page/project-picture";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { LearnThis } from "./learn-this";
import { PersonLink } from "./person-link";
import { useCloseTo } from "./use-close-to";
import { type SkillFacts, useSkillDetail, useSkillLevel, useSkillName } from "./use-skill-words";

/** A test says its day in full; lessons finished read as they do on the row. */
function useSkillLine() {
  const t = useExtracted();
  const locale = useAppLocale();
  const getDetail = useSkillDetail();
  const getLevel = useSkillLevel();

  return (skill: SkillFacts) => {
    if (!skill.test) {
      return getDetail(skill);
    }

    const { testedOn } = skill.test;

    return [
      getLevel(skill),
      t({
        description: "Under a skill somebody passed the test of. {date} is a whole date.",
        message: "Tested on {date}",
        values: {
          date: formatIsoDate({
            isoDate: testedOn,
            locale,
            role: "sentence",
            today: testedOn,
            year: "always",
          }),
        },
      }),
    ]
      .filter(Boolean)
      .join(" · ");
  };
}

const HINTS = 0;

/** What the test was: how much it asked, and that nothing helped. */
function TestFacts({ questions }: { questions: number }) {
  const t = useExtracted();

  return (
    <div className="flex gap-12">
      <Readout
        label={t({
          description: "Under a number: how many questions somebody's test had.",
          message: "{count, plural, one {question} other {questions}}",
          values: { count: questions },
        })}
      >
        {questions}
      </Readout>
      <Readout
        label={t({ description: "Under a zero: nobody gets hints in a test.", message: "hints" })}
      >
        {HINTS}
      </Readout>
    </div>
  );
}

function SkillTopics({ topics }: { topics: readonly string[] }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Over what the test somebody passed, or the lessons they finished, covered.",
          message: "What it covered",
        })}
      </PageSectionTitle>
      <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {topics.map((topic) => (
          <li className="text-sm leading-5" key={topic}>
            {topic}
          </li>
        ))}
      </ul>
    </PageSection>
  );
}

function SkillProjects({ home, projects }: { home: string; projects: PublicSkill["projects"] }) {
  return (
    <span className="grid grid-cols-2 gap-3">
      {projects.map(({ id, imageUrl, title }) => (
        <PersonLink
          className="press focus-visible:ring-ring/50 flex flex-col gap-2 rounded-lg outline-none [--press-scale:0.98] focus-visible:ring-[3px]"
          href={`${home}/projects/${id}`}
          key={id}
        >
          <ProjectPicture className="rounded-lg" imageUrl={imageUrl} sizes="14rem" />
          <span className="text-compact font-medium text-pretty">{title}</span>
        </PersonLink>
      ))}
    </span>
  );
}

/** Where a skill shows: the work it went into, then the jobs. */
function SkillWhere({ home, skill }: { home: string; skill: PublicSkill }) {
  const t = useExtracted();
  const { person, projects, roles } = skill;

  if (projects.length === 0 && roles.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Over the work and jobs a skill of somebody's went into. {name} is theirs.",
          message: "Where {name} did it",
          values: { name: person.name },
        })}
      </PageSectionTitle>
      {projects.length > 0 && <SkillProjects home={home} projects={projects} />}
      {roles.length > 0 && (
        <ul className="flex flex-col gap-2">
          {roles.map(({ placeName, title }) => (
            <li className="flex flex-col" key={`${title} ${placeName}`}>
              <span className="text-sm font-medium wrap-anywhere">{title}</span>
              <span className="text-muted-foreground text-xs wrap-anywhere">{placeName}</span>
            </li>
          ))}
        </ul>
      )}
    </PageSection>
  );
}

/** What's behind a skill, at its own address over the list it's on. Closing it goes back to the list. */
export function SkillSheet({
  home,
  list,
  skill,
}: {
  home: string;
  list: string;
  skill: PublicSkill;
}) {
  const t = useExtracted();
  const getLine = useSkillLine();
  const getName = useSkillName();
  const { close, isOpen } = useCloseTo(list);
  const getLanguageSkill = useLanguageSkillName();
  const line = getLine(skill);
  const name = getName(skill);

  const topics =
    skill.topics.length === 0 && skill.test && skill.targetLanguage
      ? LANGUAGE_SKILLS.map((part) => getLanguageSkill(part))
      : skill.topics;

  return (
    <Drawer onOpenChange={(open) => !open && close()} open={isOpen}>
      <DrawerPopup initialFocus={false}>
        <SheetHeader>
          <DrawerTitle className="flex items-center gap-2">
            <span className="min-w-0 wrap-anywhere">{name}</span>
            {skill.test && <DoneMark className="size-5" />}
          </DrawerTitle>
          {line && <DrawerDescription>{line}</DrawerDescription>}
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-7 pt-3">
          {skill.test?.questions && <TestFacts questions={skill.test.questions} />}
          {topics.length > 0 && <SkillTopics topics={topics} />}
          <SkillWhere home={home} skill={skill} />
        </DrawerContent>
        <DrawerFooter>
          <LearnThis
            goal={t({
              description:
                "The goal somebody's plan starts from, in the learner's own voice. {skill} is what they want to learn.",
              message: "Learn {skill}",
              values: { skill: name },
            })}
          />
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
