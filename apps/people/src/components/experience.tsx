import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { ProjectPicture } from "@zoonk/ui/patterns/person-page/project-picture";
import { Timeline, TimelinePlace, TimelineRole } from "@zoonk/ui/patterns/person-page/timeline";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { SITE_URL } from "@zoonk/utils/url";
import { useExtracted } from "next-intl";
import { PageLink } from "./page-link";

type Role = PublicPerson["experience"][number]["roles"][number];

function useYears() {
  const t = useExtracted();

  function getYears({ ended, isCurrent, started }: Role): string | null {
    if (isCurrent) {
      return (
        started &&
        t({
          description: "The years of a job someone still has. {year} is when it started.",
          message: "{year} – now",
          values: { year: String(started.year) },
        })
      );
    }

    // copied-on-purpose: this app takes nothing from the learner's packages, so its pages stay small.
    const years = [started?.year, ended?.year].filter((year) => year !== undefined);
    return years.length > 0 ? [...new Set(years)].join(" – ") : null;
  }

  return getYears;
}

function RolePictures({ projects }: Pick<Role, "projects">) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      {projects.map(({ id, imageUrl, title }) => (
        <PageLink
          aria-label={title}
          className="press focus-visible:ring-ring/50 rounded-lg outline-none [--press-scale:0.98] focus-visible:ring-[3px]"
          href={`/projects/${id}`}
          key={id}
        >
          <ProjectPicture
            className="rounded-lg"
            imageUrl={imageUrl}
            sizes="(width >= 48rem) 13rem, 28vw"
          />
        </PageLink>
      ))}
    </div>
  );
}

function PersonRole({ company, role }: { company: string; role: Role }) {
  const t = useExtracted();
  const getYears = useYears();

  const confirmed = t({
    description: "What the blue check beside somebody's job means. {company} is where they worked.",
    message: "Confirmed by {company}",
    values: { company },
  });

  return (
    <TimelineRole
      confirmed={role.isConfirmed ? confirmed : undefined}
      line={role.line}
      title={role.title}
      years={getYears(role)}
    >
      {role.projects.length > 0 && <RolePictures projects={role.projects} />}
    </TimelineRole>
  );
}

export function Experience({ person }: { person: PublicPerson }) {
  const t = useExtracted();
  const home = person.language === DEFAULT_LOCALE ? SITE_URL : `${SITE_URL}/${person.language}`;

  return (
    <Timeline
      className="max-w-form"
      education={t({
        description: "On somebody's page, over the schools and courses, under their jobs.",
        message: "Education",
      })}
      places={person.experience}
    >
      {/* copied-on-purpose: this page sends no script, so its rows and links are its own. */}
      {({ brand, name, roles }) => (
        <TimelinePlace
          brand={brand}
          key={roles[0]?.id ?? name}
          name={name}
          renderName={
            brand
              ? (content) => (
                  <a className="soft-link" href={`${home}/b/${brand.slug}`}>
                    {content}
                  </a>
                )
              : undefined
          }
        >
          {roles.map((role) => (
            <PersonRole company={name} key={role.id} role={role} />
          ))}
        </TimelinePlace>
      )}
    </Timeline>
  );
}
