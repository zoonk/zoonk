import { type PublicProject } from "@zoonk/core/people/public/contract";
import {
  ListGroup,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Page, PageSection, PageSectionTitle, PageTitle } from "@zoonk/learn/_components/page";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { cn } from "@zoonk/ui/lib/utils";
import { PersonPhoto } from "@zoonk/ui/patterns/person-page/person-photo";
import { ProjectPicture } from "@zoonk/ui/patterns/person-page/project-picture";
import { getLinkName } from "@zoonk/ui/patterns/person-page/social-links";
import { ArrowUpRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { VerifiedMark } from "../profile/verified-mark";
import { LearnThis } from "./learn-this";
import { getPersonHref } from "./person-href";
import { PersonLink } from "./person-link";
import { useProjectGoal } from "./use-project-goal";
import { useSkillName } from "./use-skill-words";

export type ShownProject = Pick<
  PublicProject,
  "about" | "id" | "imageUrl" | "line" | "link" | "title"
> & { skills: readonly Pick<PublicProject["skills"][number], "id" | "name" | "targetLanguage">[] };

function ProjectSkills({ home, skills }: { home: string; skills: ShownProject["skills"] }) {
  const t = useExtracted();
  const getName = useSkillName();

  return (
    <PageSection className="gap-1">
      <PageSectionTitle>
        {t({
          description: "Over the skills somebody used in a project of theirs.",
          message: "Skills in it",
        })}
      </PageSectionTitle>
      <ListGroup>
        {skills.map((skill) => (
          <ListRowLink href={`${home}/skills/${skill.id}`} key={skill.id}>
            <ListRowContent>
              <ListRowTitle>{getName(skill)}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
    </PageSection>
  );
}

function ProjectLink({ link }: { link: NonNullable<ShownProject["link"]> }) {
  return (
    <a
      className="soft-link hit-area relative flex items-center gap-1 self-start text-sm font-medium"
      href={link.url}
      rel="noopener noreferrer"
      target="_blank"
    >
      {getLinkName(link.url)}
      <ArrowUpRightIcon aria-hidden="true" className="size-4" />
    </a>
  );
}

function MadeBy({
  home,
  person: { isVerified, name, now, photoUrl },
}: {
  home: string;
  person: PublicProject["person"];
}) {
  return (
    <PersonLink
      className="focus-visible:ring-ring/50 hit-area relative flex items-center gap-3 self-start rounded-xl outline-none focus-visible:ring-[3px]"
      href={home}
    >
      <PersonPhoto className="size-9" name={name} photo={photoUrl} />
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 text-sm font-semibold tracking-tight wrap-anywhere">{name}</span>
          {isVerified && <VerifiedMark className="size-4" />}
        </span>
        {now && <span className="text-muted-foreground text-xs">{now.title}</span>}
      </span>
    </PersonLink>
  );
}

/** Something somebody made: its picture, what it was, what it took and whose it is. */
export function ProjectDetails({
  by,
  home,
  project,
}: {
  /** Whose it is, or null on one's own. */
  by: PublicProject["person"] | null;
  home: string;
  project: ShownProject;
}) {
  const { about, imageUrl, line, link, skills, title } = project;
  const words = about ?? line;

  return (
    <div
      className={cn(
        "grid gap-8 pt-2 lg:gap-12",
        imageUrl ? "xl:grid-cols-[1.35fr_1fr]" : "max-w-form",
      )}
    >
      {imageUrl && (
        <ProjectPicture
          className="max-w-3xl self-start"
          imageUrl={imageUrl}
          isMain
          sizes="(width >= 80rem) 42rem, (width >= 48rem) 48rem, 100vw"
        />
      )}
      <div className="max-w-form flex flex-col gap-7">
        <div className="flex flex-col gap-3">
          <PageTitle className="wrap-anywhere">{title}</PageTitle>
          {words && <p className="text-base leading-7 text-pretty whitespace-pre-line">{words}</p>}
          {link && <ProjectLink link={link} />}
        </div>
        {skills.length > 0 && <ProjectSkills home={home} skills={skills} />}
        {by && <MadeBy home={home} person={by} />}
      </div>
    </div>
  );
}

export function PersonProjectPage({
  menu,
  project,
}: {
  menu: React.ReactNode;
  project: PublicProject;
}) {
  const { person, title } = project;
  const getGoal = useProjectGoal();

  return (
    <>
      <LearnPageBar
        back={{ href: getPersonHref(person.username), label: person.name }}
        title={title}
      >
        {menu}
      </LearnPageBar>
      <Page>
        <ProjectDetails by={person} home={getPersonHref(person.username)} project={project} />
        <BottomBar>
          <BottomBarActions>
            <LearnThis goal={getGoal(project)} />
          </BottomBarActions>
        </BottomBar>
      </Page>
    </>
  );
}
