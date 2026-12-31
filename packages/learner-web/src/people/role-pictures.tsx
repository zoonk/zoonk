import { type ProjectPicture as Picture } from "@zoonk/core/people/public/contract";
import { ProjectPicture } from "@zoonk/ui/patterns/person-page/project-picture";
import { PersonLink } from "./person-link";

/** Up to three things someone made at a job, by their pictures. */
export function RolePictures({ home, projects }: { home: string; projects: readonly Picture[] }) {
  return (
    projects.length > 0 && (
      <span className="grid grid-cols-3 gap-2 pt-2.5 sm:gap-3">
        {projects.map(({ id, imageUrl, title }) => (
          <PersonLink
            aria-label={title}
            className="press focus-visible:ring-ring/50 pointer-events-auto rounded-lg outline-none [--press-scale:0.98] focus-visible:ring-[3px]"
            href={`${home}/projects/${id}`}
            key={id}
          >
            <ProjectPicture
              className="rounded-lg"
              imageUrl={imageUrl}
              sizes="(width >= 48rem) 13rem, 28vw"
            />
          </PersonLink>
        ))}
      </span>
    )
  );
}
