import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { InterestList } from "@zoonk/ui/patterns/person-page/interests";
import {
  PROJECT_TILE_CLASS,
  ProjectTileContent,
} from "@zoonk/ui/patterns/person-page/project-tile";
import { PERSON_ROW_CLASS, PersonRows } from "@zoonk/ui/patterns/person-page/rows";
import { SkillWords, SkillWork } from "@zoonk/ui/patterns/person-page/skill-row";
import { PLACE_LINK_CLASS, Timeline, TimelineRole } from "@zoonk/ui/patterns/person-page/timeline";
import { useExtracted } from "next-intl";
import { getPersonHref } from "./person-href";
import { PersonLink } from "./person-link";
import { type PersonTab } from "./person-tab-list";
import { PROJECT_GRID_SIZES, ProjectGrid } from "./project-grid";
import { RolePictures } from "./role-pictures";
import { useEducationName } from "./use-education-name";
import { useInterestNames } from "./use-interest-names";
import { useRoleWords } from "./use-role-words";
import { useSkillFacts, useSkillName } from "./use-skill-words";

type Props = { person: PublicPerson };

function Experience({ person: { experience, username } }: Props) {
  const getWords = useRoleWords();
  const education = useEducationName();

  return (
    <Timeline className="max-w-form" education={education} places={experience}>
      {({ place, role }) => {
        const { brand } = place;

        return (
          <TimelineRole
            key={role.id}
            place={place}
            renderPlace={
              brand
                ? (content) => (
                    <PersonLink className={PLACE_LINK_CLASS} href={`/b/${brand.slug}`}>
                      {content}
                    </PersonLink>
                  )
                : undefined
            }
            {...getWords({ company: place.name, role })}
          >
            <RolePictures home={getPersonHref(username)} projects={role.projects} />
          </TimelineRole>
        );
      }}
    </Timeline>
  );
}

function Projects({ person: { projects, username } }: Props) {
  return (
    <ProjectGrid>
      {projects.map((project, index) => (
        <li key={project.id}>
          <PersonLink
            className={PROJECT_TILE_CLASS}
            href={`${getPersonHref(username)}/projects/${project.id}`}
          >
            <ProjectTileContent isMain={index === 0} project={project} sizes={PROJECT_GRID_SIZES} />
          </PersonLink>
        </li>
      ))}
    </ProjectGrid>
  );
}

function Skills({ person: { skills, username } }: Props) {
  const getFacts = useSkillFacts();
  const getName = useSkillName();
  const hasMarks = skills.some(({ test }) => test);

  return (
    <PersonRows className="max-w-form">
      {skills.map((skill) => (
        <li key={skill.id}>
          <PersonLink
            className={cn(
              PERSON_ROW_CLASS,
              "press group/busy hover:before:bg-muted/70 active:before:bg-muted focus-visible:before:ring-ring/50 before:-inset-x-bleed relative isolate outline-none [--press-scale:0.99] before:absolute before:inset-y-0.5 before:-z-10 before:rounded-lg before:transition-colors focus-visible:before:ring-[3px] focus-visible:before:ring-inset",
            )}
            href={`${getPersonHref(username)}/skills/${skill.id}`}
          >
            <SkillWords
              facts={getFacts(skill)}
              hasMarks={hasMarks}
              isTested={skill.test !== null}
              name={getName(skill)}
            />
            <SkillWork brands={skill.brands} pictures={skill.pictures} />
            <RowChevron />
          </PersonLink>
        </li>
      ))}
    </PersonRows>
  );
}

function Interests({ person: { interests } }: Props) {
  const t = useExtracted();
  const names = useInterestNames();

  return (
    <InterestList
      interests={interests.map(({ id, line, product, title, verb }) => ({
        id,
        kind: verb,
        line: product ? (
          <PersonLink
            className="hover:text-foreground focus-visible:ring-ring/50 hit-area relative rounded-sm outline-none hover:underline focus-visible:ring-[3px]"
            href={`/b/${product.brandSlug}/products/${product.slug}`}
          >
            {line ?? product.name}
          </PersonLink>
        ) : (
          line
        ),
        title,
      }))}
      names={{
        ...names,
        all: t({
          description: "[catalog-filter] A filter's first choice: interests of every kind.",
          message: "All",
        }),
        legend: t({
          description: "A tab on somebody's page: what they like to read, watch, listen to and do.",
          message: "Interests",
        }),
      }}
    />
  );
}

const CONTENT = {
  experience: Experience,
  interests: Interests,
  projects: Projects,
  skills: Skills,
} satisfies Record<PersonTab, React.ComponentType<Props>>;

export function PersonTabContent({ person, tab }: { person: PublicPerson; tab: PersonTab }) {
  const Content = CONTENT[tab];
  return <Content person={person} />;
}
