import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { ProjectTile } from "./project-tile";

export function Projects({ person }: { person: PublicPerson }) {
  return (
    <ul className="grid gap-x-6 gap-y-9 sm:grid-cols-2">
      {person.projects.map((project, index) => (
        <li key={project.id}>
          <ProjectTile
            isFirst={index === 0}
            project={project}
            sizes="(width >= 72rem) 34rem, (width >= 40rem) 50vw, 100vw"
          />
        </li>
      ))}
    </ul>
  );
}
