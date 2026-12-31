"use client";

import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { Timeline, TimelineRole } from "@zoonk/ui/patterns/person-page/timeline";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { RolePictures } from "../role-pictures";
import { useEducationName } from "../use-education-name";
import { useRoleWords } from "../use-role-words";
import { AddButton } from "./own-list";
import { useOwnPage } from "./own-page-context";
import { roleSheet } from "./own-sheets";
import { type EditedRole } from "./role-sheet";

type Place = OwnPage["experience"][number];

/** The whole job's press and its fill, behind words that let a press through (craft E7). */
const OPEN_JOB_CLASS = cn(
  "pointer-events-auto text-left outline-none",
  "before:-inset-x-bleed before:absolute before:-inset-y-2.5 before:-z-10 before:rounded-lg before:transition-colors",
  "hover:before:bg-muted/70 active:before:bg-muted focus-visible:before:ring-ring/50 focus-visible:before:ring-[3px] focus-visible:before:ring-inset",
);

/** A job as others see it, which opens to change it. */
function OwnRole({
  heading,
  onOpen,
  place,
  role,
}: {
  heading: React.ReactNode;
  onOpen: () => void;
  place: Place;
  role: Place["roles"][number];
}) {
  const { home } = useOwnPage();
  const words = useRoleWords()({ company: place.name, role });

  // Two jobs with one title are told apart by where and when.
  const name = [words.title, words.confirmed ?? place.name, words.years].filter(Boolean).join(", ");

  return (
    <TimelineRole
      className="pointer-events-none"
      end={<RowChevron />}
      heading={heading}
      isShown={role.isShown}
      kind={place.kind}
      renderTitle={(title) => (
        <button
          {...roleSheet.opener}
          aria-label={name}
          className={OPEN_JOB_CLASS}
          onClick={onOpen}
          type="button"
        >
          {title}
        </button>
      )}
      {...words}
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

  const add = (kind: EditedRole["kind"]) => setEdited({ kind, place: null, role: null });

  return (
    <div className="max-w-form w-full">
      <Timeline
        add={{
          school: (
            <AddButton {...roleSheet.opener} onClick={() => add("school")}>
              {t({
                description: "Over the fields of a school or course, on one's own page.",
                message: "Add a school",
              })}
            </AddButton>
          ),
          work: (
            <AddButton {...roleSheet.opener} onClick={() => add("work")}>
              {t({
                description: "Over the fields of a job somebody has or had, on their own page.",
                message: "Add your work",
              })}
            </AddButton>
          ),
        }}
        education={education}
        places={page.experience}
      >
        {({ heading, place, role }) => (
          <OwnRole
            heading={heading}
            key={role.id}
            onOpen={() => setEdited({ kind: place.kind, place, role })}
            place={place}
            role={role}
          />
        )}
      </Timeline>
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
