"use client";

import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import {
  Timeline,
  TimelinePlace,
  TimelineRoleWords,
} from "@zoonk/ui/patterns/person-page/timeline";
import { BriefcaseIcon, GraduationCapIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { BrandNameLink } from "../brand-name-link";
import { RolePictures } from "../role-pictures";
import { useEducationName } from "../use-education-name";
import { useRoleWords } from "../use-role-words";
import { AddTile } from "./own-list";
import { useOwnPage } from "./own-page-context";
import { roleSheet } from "./own-sheets";
import { type EditedRole } from "./role-sheet";

/** A job as others see it, which opens to change it. One they hid is faint. */
function OwnRole({
  company,
  onOpen,
  role,
}: {
  company: string;
  onOpen: () => void;
  role: OwnPage["experience"][number]["roles"][number];
}) {
  const { home } = useOwnPage();
  const getWords = useRoleWords();

  return (
    <div className="flex flex-col gap-3">
      <button
        {...roleSheet.opener}
        className={cn(
          // A job with a title alone is still tall enough to press, in the room under it.
          "press focus-visible:ring-ring/50 -mb-5 flex w-full items-start gap-2 rounded-lg pb-5 text-left transition-opacity outline-none [--press-scale:0.99] focus-visible:ring-[3px]",
          !role.isShown && "opacity-50",
        )}
        onClick={onOpen}
        type="button"
      >
        <TimelineRoleWords {...getWords({ company, role })} />
        <span className="flex h-6 items-center">
          <RowChevron />
        </span>
      </button>
      <RolePictures home={home} projects={role.projects} />
    </div>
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
          {(place) => (
            <TimelinePlace
              brand={place.brand}
              key={place.roles[0]?.id ?? place.name}
              name={place.name}
              renderName={(content) =>
                place.brand ? <BrandNameLink brand={place.brand}>{content}</BrandNameLink> : content
              }
            >
              {place.roles.map((role) => (
                <OwnRole
                  company={place.name}
                  key={role.id}
                  onOpen={() => setEdited({ kind: place.kind, place, role })}
                  role={role}
                />
              ))}
            </TimelinePlace>
          )}
        </Timeline>
      )}
      {page.experience.length > 0 ? (
        <AddTile
          {...roleSheet.opener}
          icon={PlusIcon}
          onClick={() => add("work")}
          title={t({
            description: "On one's own page, under the jobs and schools that are there.",
            message: "Add a job or school",
          })}
        />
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
