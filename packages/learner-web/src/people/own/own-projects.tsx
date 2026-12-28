"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import {
  PROJECT_TILE_CLASS,
  ProjectTileContent,
} from "@zoonk/ui/patterns/person-page/project-tile";
import { ImageIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ProfileEmpty } from "../../profile/profile-empty";
import { PersonLink } from "../person-link";
import { PROJECT_GRID_SIZES, ProjectGrid } from "../project-grid";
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

  const addProject = t({
    description: "Adds something somebody made to their page.",
    message: "Add a project",
  });

  const add = (
    <Button
      {...projectSheet.opener}
      icon={<PlusIcon aria-hidden="true" />}
      onClick={() => setIsAdding(true)}
      variant="outline"
    >
      {addProject}
    </Button>
  );

  return (
    <>
      {page.projects.length > 0 ? (
        <div className="flex flex-col items-start gap-8">
          <ProjectGrid className="w-full">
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
          {add}
        </div>
      ) : (
        <ProfileEmpty
          action={add}
          icon={ImageIcon}
          title={t({
            description: "On one's own page with no projects yet: what a project can be.",
            message: "Something you made or did",
          })}
        >
          {t({
            description: "Under “Something you made or did”, over the button that adds one.",
            message: "A photo and a sentence are enough.",
          })}
        </ProfileEmpty>
      )}
      {isAdding && <projectSheet.Sheet onClose={() => setIsAdding(false)} project={null} />}
    </>
  );
}
