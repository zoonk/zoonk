"use client";

import { cn } from "@zoonk/ui/lib/utils";
import {
  PROJECT_TILE_CLASS,
  ProjectTileContent,
} from "@zoonk/ui/patterns/person-page/project-tile";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PersonLink } from "../person-link";
import { PROJECT_GRID_SIZES, ProjectGrid } from "../project-grid";
import { AddButton } from "./own-list";
import { useOwnPage } from "./own-page-context";
import { projectSheet } from "./own-sheets";
import { RowSwitch } from "./row-switch";

/** Level with a tile's title and outside its link, whatever is over them. */
function TitleEnd({ children, hasPicture }: { children: React.ReactNode; hasPicture: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-end gap-3">
      {hasPicture && <span className="aspect-3/2 w-full" />}
      <span className="pointer-events-auto flex">{children}</span>
    </div>
  );
}

export function OwnProjects() {
  const t = useExtracted();
  const { home, page } = useOwnPage();
  const [isAdding, setIsAdding] = useState(false);
  projectSheet.useLoadAfterPage();

  return (
    <>
      <div className="flex flex-col gap-8">
        {page.projects.length > 0 && (
          <ProjectGrid>
            {page.projects.map((project, index) => (
              <li className="relative" key={project.id}>
                <PersonLink
                  className={cn(PROJECT_TILE_CLASS, "*:last:pe-12")}
                  href={`${home}/projects/${project.id}`}
                >
                  <ProjectTileContent
                    isMain={index === 0}
                    isMuted={!project.isShown}
                    project={project}
                    sizes={PROJECT_GRID_SIZES}
                  />
                </PersonLink>
                <TitleEnd hasPicture={project.imageUrl !== null}>
                  <RowSwitch
                    id={project.id}
                    isShown={project.isShown}
                    label={project.title}
                    section="projects"
                  />
                </TitleEnd>
              </li>
            ))}
          </ProjectGrid>
        )}
        <AddButton {...projectSheet.opener} onClick={() => setIsAdding(true)}>
          {t({
            description: "Adds something somebody made to their page.",
            message: "Add a project",
          })}
        </AddButton>
      </div>
      {isAdding && <projectSheet.Sheet onClose={() => setIsAdding(false)} project={null} />}
    </>
  );
}
