import { type Project, type PublicPerson, type Skill } from "@/lib/person";
import { getTabTitles } from "@/lib/tab-titles";
import { listTabs } from "@/lib/tabs";
import { ArrowUpRightIcon, ChevronLeftIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PageLink } from "./page-link";
import { Picture } from "./picture";
import { ProjectTile } from "./project-tile";
import { Row, RowWords, Rows } from "./rows";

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
      className="decoration-foreground/25 flex items-center gap-1 self-start text-sm font-medium underline underline-offset-4"
      href={url}
      rel="noopener noreferrer"
      target="_blank"
    >
      {new URL(url).hostname.replace(/^www\./u, "")}
      <ArrowUpRightIcon aria-hidden="true" className="size-4" />
    </a>
  );
}

function ProjectSkills({ skills }: { skills: readonly Skill[] }) {
  const t = useExtracted();

  return (
    <section className="flex flex-col gap-1">
      <h2 className="text-sm font-semibold">
        {t({
          description: "Over the skills somebody used in a project of theirs.",
          message: "Skills in it",
        })}
      </h2>
      <Rows>
        {skills.map(({ id, name }) => (
          <Row key={id}>
            <RowWords title={name} />
          </Row>
        ))}
      </Rows>
    </section>
  );
}

export function ProjectDetails({ person, project }: { person: PublicPerson; project: Project }) {
  const skills = person.skills.filter(({ projectIds }) => projectIds.includes(project.id));
  const words = project.about ?? project.line;

  return (
    <div
      className={`grid gap-7 pt-2 lg:gap-12 lg:pt-4 ${project.imageUrl ? "lg:grid-cols-[1.5fr_1fr]" : "max-w-form"}`}
    >
      <Picture isFirst project={project} sizes="(width >= 72rem) 40rem, 100vw" />
      <div className="flex flex-col gap-7">
        <div className="flex flex-col gap-3">
          <h1 className="text-title text-balance wrap-anywhere">{project.title}</h1>
          {words && <p className="text-base leading-7 text-pretty whitespace-pre-line">{words}</p>}
          {project.url && <ProjectWebsite url={project.url} />}
        </div>
        {skills.length > 0 && <ProjectSkills skills={skills} />}
      </div>
    </div>
  );
}

export function MoreProjects({ person, project }: { person: PublicPerson; project: Project }) {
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
