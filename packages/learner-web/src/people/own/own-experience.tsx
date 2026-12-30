"use client";

import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { Button } from "@zoonk/ui/components/button";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { Timeline, TimelineRole } from "@zoonk/ui/patterns/person-page/timeline";
import { BriefcaseIcon, GraduationCapIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { RolePictures } from "../role-pictures";
import { useEducationName } from "../use-education-name";
import { useRoleWords } from "../use-role-words";
import { AddTile } from "./own-list";
import { useOwnPage } from "./own-page-context";
import { roleSheet } from "./own-sheets";
import { type EditedRole } from "./role-sheet";

type Place = OwnPage["experience"][number];

/** Over the whole job, its years included, with its fill behind the words (craft E7). */
const OPEN_JOB_CLASS = cn(
  "after:-inset-x-bleed text-left outline-none after:absolute after:-inset-y-2 after:z-1",
  "before:-inset-x-bleed before:absolute before:-inset-y-2 before:-z-10 before:rounded-lg before:transition-colors",
  "hover:before:bg-muted/70 active:before:bg-muted focus-visible:before:ring-ring/50 focus-visible:before:ring-[3px] focus-visible:before:ring-inset",
);

/** A job as others see it, which opens to change it. One they hid is faint. */
function OwnRole({
  onOpen,
  place,
  role,
}: {
  onOpen: () => void;
  place: Place;
  role: Place["roles"][number];
}) {
  const { home } = useOwnPage();
  const getWords = useRoleWords();

  return (
    <TimelineRole
      className={cn("transition-opacity", !role.isShown && "opacity-50")}
      end={<RowChevron />}
      place={place}
      renderTitle={(title) => (
        <button {...roleSheet.opener} className={OPEN_JOB_CLASS} onClick={onOpen} type="button">
          {title}
        </button>
      )}
      {...getWords({ company: place.name, role })}
    >
      <RolePictures home={home} projects={role.projects} />
    </TimelineRole>
  );
}

export function OwnExperience() {
  const t = useExtracted();
  const { page } = useOwnPage();
  const education = useEducationName();
  const [edited, setEdited] = useState<EditedRole | null>(null);
  roleSheet.useLoadAfterPage();

  const addJob = t({
    description: "Over the fields of a job somebody has or had, on their own page.",
    message: "Add your work",
  });

  const addSchool = t({
    description: "Over the fields of a school or course, on one's own page.",
    message: "Add a school",
  });

  const add = (kind: EditedRole["kind"]) => setEdited({ kind, place: null, role: null });

  return (
    <div className="max-w-form flex w-full flex-col gap-8 sm:gap-10">
      {page.experience.length > 0 && (
        <Timeline education={education} places={page.experience}>
          {({ place, role }) => (
            <OwnRole
              key={role.id}
              onOpen={() => setEdited({ kind: place.kind, place, role })}
              place={place}
              role={role}
            />
          )}
        </Timeline>
      )}
      {page.experience.length > 0 ? (
        <Button
          {...roleSheet.opener}
          className="self-start sm:ms-29"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => add("work")}
          variant="outline"
        >
          {t({
            description: "On one's own page, under the jobs and schools that are there.",
            message: "Add a job or school",
          })}
        </Button>
      ) : (
        <div className="flex flex-col gap-5">
          <AddTile
            {...roleSheet.opener}
            icon={BriefcaseIcon}
            onClick={() => add("work")}
            title={addJob}
          />
          <AddTile
            {...roleSheet.opener}
            icon={GraduationCapIcon}
            onClick={() => add("school")}
            title={addSchool}
          />
        </div>
      )}
      {edited && (
        <roleSheet.Sheet
          edited={edited}
          key={edited.role?.id ?? edited.kind}
          onClose={() => setEdited(null)}
        />
      )}
    </div>
  );
}
