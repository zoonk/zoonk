import { type Project, type PublicPerson, type Role } from "@/lib/person";
import { Timeline, TimelinePlace, TimelineRole } from "@zoonk/ui/patterns/person-page/timeline";
import { useExtracted } from "next-intl";
import { PageLink } from "./page-link";
import { Picture } from "./picture";

const PICTURES = 3;

/** Roles that follow each other at one place are one entry. */
function groupByPlace(roles: readonly Role[]): Role[][] {
  const starts = roles.flatMap((role, index) =>
    roles[index - 1]?.place.name === role.place.name ? [] : [index],
  );

  return starts.map((start, index) => roles.slice(start, starts[index + 1]));
}

function useYears() {
  const t = useExtracted();

  function getYears({ endedYear, isCurrent, startedYear }: Role): string | null {
    if (isCurrent) {
      return startedYear === null
        ? null
        : t({
            description: "The years of a job someone still has. {year} is when it started.",
            message: "{year} – now",
            values: { year: String(startedYear) },
          });
    }

    const years = [startedYear, endedYear].filter((year) => year !== null);
    return years.length > 0 ? [...new Set(years)].join(" – ") : null;
  }

  return getYears;
}

function RolePictures({ projects }: { projects: readonly Project[] }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      {projects.map((project) => (
        <PageLink
          aria-label={project.title}
          className="press focus-visible:ring-ring/50 rounded-lg outline-none [--press-scale:0.98] focus-visible:ring-[3px]"
          href={`/projects/${project.id}`}
          key={project.id}
        >
          <Picture className="rounded-lg" project={project} sizes="(width >= 48rem) 13rem, 28vw" />
        </PageLink>
      ))}
    </div>
  );
}

function PersonRole({ person, role }: { person: PublicPerson; role: Role }) {
  const t = useExtracted();
  const getYears = useYears();

  const projects = person.projects
    .filter(({ id, imageUrl }) => imageUrl && role.projectIds.includes(id))
    .slice(0, PICTURES);

  const confirmed = t({
    description: "What the check beside somebody's job means. {place} is the company.",
    message: "Confirmed by {place}",
    values: { place: role.place.name },
  });

  return (
    <TimelineRole
      confirmed={role.isConfirmed ? confirmed : undefined}
      line={role.line}
      title={role.title}
      years={getYears(role)}
    >
      {projects.length > 0 && <RolePictures projects={projects} />}
    </TimelineRole>
  );
}

export function Experience({ person }: { person: PublicPerson }) {
  return (
    <Timeline className="max-w-form">
      {groupByPlace(person.roles).map((roles) =>
        roles.slice(0, 1).map(({ id, place }) => (
          <TimelinePlace key={id} logo={place.logo} name={place.name}>
            {roles.map((role) => (
              <PersonRole key={role.id} person={person} role={role} />
            ))}
          </TimelinePlace>
        )),
      )}
    </Timeline>
  );
}
