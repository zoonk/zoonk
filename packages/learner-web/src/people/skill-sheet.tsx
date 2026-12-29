"use client";

import { LANGUAGE_SKILLS } from "@zoonk/core/language/levels/skill-level-rules";
import { type PublicSkill } from "@zoonk/core/people/public/contract";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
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
import { normalizeString } from "@zoonk/utils/string";
import { useExtracted } from "next-intl";
import { LearnThis } from "./learn-this";
import { PersonLink } from "./person-link";
import { SkillTopics, TestFacts, useSkillLine } from "./skill-proof";
import { useCloseTo } from "./use-close-to";
import { useSkillName } from "./use-skill-words";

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

  const covered =
    skill.topics.length === 0 && skill.test && skill.targetLanguage
      ? LANGUAGE_SKILLS.map((part) => getLanguageSkill(part))
      : skill.topics;

  const repeatsName = covered.every((topic) => normalizeString(topic) === normalizeString(name));

  return (
    <Drawer onOpenChange={(open) => !open && close()} open={isOpen}>
      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle className="flex items-center gap-2">
            <span className="min-w-0 wrap-anywhere">{name}</span>
            {skill.test && <DoneMark className="size-5" />}
          </DrawerTitle>
          {line && <DrawerDescription>{line}</DrawerDescription>}
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-7 pt-3">
          {skill.test?.questions && <TestFacts questions={skill.test.questions} />}
          {!repeatsName && <SkillTopics topics={covered} />}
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
