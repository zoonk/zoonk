import { getSkillName } from "@/lib/skill-name";
import { getTabTitles } from "@/lib/tab-titles";
import { listTabs } from "@/lib/tabs";
import { type PublicPerson, type PublicProject } from "@zoonk/core/people/public/contract";
import { ProjectPicture } from "@zoonk/ui/patterns/person-page/project-picture";
import { PERSON_ROW_CLASS, PersonRowWords, PersonRows } from "@zoonk/ui/patterns/person-page/rows";
import { ArrowUpRightIcon, ChevronLeftIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PageLink } from "./page-link";
import { ProjectTile } from "./project-tile";

const MORE = 3;

export async function BackToProjects({ person }: { person: PublicPerson }) {
  const titles = await getTabTitles();
  const tab = listTabs(person).find(({ name }) => name === "projects");

  return tab ? (
    <div className="flex min-h-11 items-center lg:pt-4">
      <PageLink
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 hit-area press text-compact relative -ml-1.5 flex items-center gap-1 rounded-md font-medium outline-none focus-visible:ring-[3px]"
        href={tab.href}
      >
        <ChevronLeftIcon aria-hidden="true" className="size-4" />
        {titles.projects}
      </PageLink>
    </div>
  ) : null;
}

function ProjectWebsite({ url }: { url: string }) {
  return (
    <a
      className="decoration-foreground/25 hit-area relative flex items-center gap-1 self-start text-sm font-medium underline underline-offset-4"
      href={url}
      rel="noopener noreferrer"
      target="_blank"
    >
      {new URL(url).hostname.replace(/^www\./u, "")}
      <ArrowUpRightIcon aria-hidden="true" className="size-4" />
    </a>
  );
}

function ProjectSkills({ language, skills }: Pick<PublicProject, "skills"> & { language: string }) {
  const t = useExtracted();

  return (
    <section className="flex flex-col gap-1">
      <h2 className="text-sm font-semibold">
        {t({
          description: "Over the skills somebody used in a project of theirs.",
          message: "Skills in it",
        })}
      </h2>
      <PersonRows>
        {skills.map((skill) => (
          <li className={PERSON_ROW_CLASS} key={skill.id}>
            <PersonRowWords title={getSkillName({ language, skill })} />
          </li>
        ))}
      </PersonRows>
    </section>
  );
}

export function ProjectDetails({
  language,
  project,
}: {
  language: string;
  project: PublicProject;
}) {
  const { link, skills } = project;
  const words = project.about ?? project.line;

  return (
    <div
      className={`grid gap-7 pt-2 lg:gap-12 lg:pt-4 ${project.imageUrl ? "lg:grid-cols-[1.5fr_1fr]" : "max-w-form"}`}
    >
      <ProjectPicture isMain imageUrl={project.imageUrl} sizes="(width >= 72rem) 40rem, 100vw" />
      <div className="flex flex-col gap-7">
        <div className="flex flex-col gap-3">
          <h1 className="text-title text-balance wrap-anywhere">{project.title}</h1>
          {words && <p className="text-base leading-7 text-pretty whitespace-pre-line">{words}</p>}
          {link && <ProjectWebsite url={link.url} />}
        </div>
        {skills.length > 0 && <ProjectSkills language={language} skills={skills} />}
      </div>
    </div>
  );
}

export function MoreProjects({
  person,
  project,
}: {
  person: PublicPerson;
  project: PublicProject;
}) {
  const t = useExtracted();
  const others = person.projects.filter(({ id }) => id !== project.id).slice(0, MORE);

  return others.length > 0 ? (
    <section className="flex flex-col gap-5 pt-14 lg:pt-20">
      <h2 className="text-section">{t("More projects")}</h2>
      <ul className="grid gap-x-6 gap-y-9 sm:grid-cols-3">
        {others.map((other) => (
          <li key={other.id}>
            <ProjectTile project={other} sizes="(width >= 40rem) 33vw, 100vw" />
          </li>
        ))}
      </ul>
    </section>
  ) : null;
}
