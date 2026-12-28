"use client";

import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { Page } from "@zoonk/learn/_components/page";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { Button } from "@zoonk/ui/components/button";
import { EyeOffIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useRouter } from "../../i18n/navigation";
import { ProjectDetails } from "../project-page";
import { OwnPageProvider, useOwnPage } from "./own-page-context";
import { projectSheet } from "./own-sheets";

type Link = React.ComponentProps<typeof ProjectDetails>["project"]["link"];

function OwnProjectScreen({ link, projectId }: { link: Link; projectId: string }) {
  const t = useExtracted();
  const router = useRouter();
  const { home, page } = useOwnPage();
  const [isEditing, setIsEditing] = useState(false);
  projectSheet.useLoadAfterPage();
  const project = page.projects.find(({ id }) => id === projectId);
  const list = `${home}/projects`;

  if (!project) {
    return null;
  }

  return (
    <>
      <LearnPageBar back={{ href: list, label: page.name }} title={project.title}>
        <Button
          {...projectSheet.opener}
          icon={<PencilIcon aria-hidden="true" />}
          onClick={() => setIsEditing(true)}
          size="bar"
          variant="outline"
        >
          {t("Edit")}
        </Button>
      </LearnPageBar>
      <Page className="gap-4">
        {!project.isShown && (
          <span className="text-muted-foreground flex items-center gap-1.5 text-sm">
            <EyeOffIcon aria-hidden="true" className="size-4" />
            {t({
              description: "Beside something on one's own page that nobody else can see.",
              message: "Only you see this",
            })}
          </span>
        )}
        <ProjectDetails
          by={null}
          home={home}
          project={{
            ...project,
            link,
            skills: page.skills.filter(({ id }) => project.skillIds.includes(id)),
          }}
        />
      </Page>
      {isEditing && (
        <projectSheet.Sheet
          onClose={() => setIsEditing(false)}
          onRemoved={() => router.replace(list)}
          project={project}
        />
      )}
    </>
  );
}

/** Something of one's own, as others see it, with the way to change it. */
export function OwnProject({
  home,
  link,
  page,
  projectId,
}: {
  home: string;
  link: Link;
  page: OwnPage;
  projectId: string;
}) {
  return (
    <OwnPageProvider home={home} page={page}>
      <OwnProjectScreen link={link} projectId={projectId} />
    </OwnPageProvider>
  );
}
