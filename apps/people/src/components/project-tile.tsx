import { type PublicPerson } from "@zoonk/core/people/public/contract";
import {
  PROJECT_TILE_CLASS,
  ProjectTileContent,
} from "@zoonk/ui/patterns/person-page/project-tile";
import { PageLink } from "./page-link";

export function ProjectTile({
  isFirst,
  project,
  sizes,
}: {
  isFirst?: boolean;
  project: PublicPerson["projects"][number];
  sizes: string;
}) {
  return (
    <PageLink className={PROJECT_TILE_CLASS} href={`/projects/${project.id}`}>
      <ProjectTileContent isMain={isFirst} project={project} sizes={sizes} />
    </PageLink>
  );
}
