import { type Project } from "@/lib/person";
import { PageLink } from "./page-link";
import { Picture } from "./picture";

export function ProjectTile({
  isFirst,
  project,
  sizes,
}: {
  isFirst?: boolean;
  project: Project;
  sizes: string;
}) {
  return (
    <PageLink
      className="group press focus-visible:ring-ring/50 flex flex-col gap-3 rounded-xl outline-none [--press-scale:0.99] focus-visible:ring-[3px]"
      href={`/projects/${project.id}`}
    >
      <Picture isFirst={isFirst} project={project} sizes={sizes} />
      <span className="flex flex-col gap-0.5">
        <span className="text-[0.9375rem] leading-snug font-semibold tracking-tight decoration-1 underline-offset-4 group-hover:underline">
          {project.title}
        </span>
        {project.line && (
          <span className="text-muted-foreground text-compact text-pretty">{project.line}</span>
        )}
      </span>
    </PageLink>
  );
}
