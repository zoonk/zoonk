"use client";

import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { PAGE_TEXT_LIMITS } from "@zoonk/core/people/profile/page-limits";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useSkillName } from "../use-skill-words";
import { EditSheet, LabeledField } from "./edit-sheet";
import { addPageSkillAction, removePageRowAction, savePageSkillAction } from "./own-page-actions";
import { useOwnPage, usePageSave } from "./own-page-context";
import { Picks } from "./picks";
import { ShownRow } from "./shown-row";
import { useRowId } from "./use-row-id";

type Skill = OwnPage["skills"][number];

type Work = { projectIds: string[]; roleIds: string[] };

/** Which of their projects and jobs a skill shows in. */
function WorkPicks({ onChange, work }: { onChange: (work: Work) => void; work: Work }) {
  const t = useExtracted();
  const { page } = useOwnPage();

  return (
    <>
      <Picks
        label={t({
          description: "Over somebody's projects, to pick the ones a skill was used in.",
          message: "Projects you used it in",
        })}
        onChange={(projectIds) => onChange({ ...work, projectIds })}
        options={page.projects.map(({ id, title }) => ({ id, name: title }))}
        picked={work.projectIds}
      />
      <Picks
        label={t({
          description: "Over somebody's jobs and schools, to pick the ones a skill was used in.",
          message: "Where you used it",
        })}
        onChange={(roleIds) => onChange({ ...work, roleIds })}
        options={page.experience.flatMap(({ name, roles }) =>
          roles.map(({ id, title }) => ({
            id,
            name: t({
              description: "One of somebody's jobs in a list to choose from.",
              message: "{title}, {place}",
              values: { place: name, title },
            }),
          })),
        )}
        picked={work.roleIds}
      />
    </>
  );
}

function SkillNameField({ name, onChange }: { name: string; onChange: (name: string) => void }) {
  const t = useExtracted();

  return (
    <LabeledField
      value={name}
      label={t({ description: "The field for a skill.", message: "What you can do" })}
    >
      {(field) => (
        <Input
          autoComplete="off"
          {...field}
          maxLength={PAGE_TEXT_LIMITS.skill}
          onChange={(event) => onChange(event.target.value)}
          value={name}
        />
      )}
    </LabeledField>
  );
}

export function AddSkillSheet({ onClose }: { onClose: () => void }) {
  const t = useExtracted();
  const id = useRowId();
  const [name, setName] = useState("");
  const { isPending, save } = usePageSave();
  const [work, setWork] = useState<Work>({ projectIds: [], roleIds: [] });

  return (
    <EditSheet
      isBusy={isPending}
      isReady={Boolean(name.trim())}
      onClose={onClose}
      onSave={() =>
        save({
          action: () => addPageSkillAction({ id, name: name.trim(), ...work }),
          onSaved: onClose,
          typed: [name.trim()],
        })
      }
      title={t({ description: "Adds something somebody can do.", message: "Add a skill" })}
    >
      <SkillNameField name={name} onChange={setName} />
      <WorkPicks onChange={setWork} work={work} />
    </EditSheet>
  );
}

/** Where a skill of theirs shows, and its name when they typed it. */
export function EditSkillSheet({ onClose, skill: opened }: { onClose: () => void; skill: Skill }) {
  const t = useExtracted();
  const getName = useSkillName();
  const { page } = useOwnPage();
  const skill = page.skills.find((row) => row.id === opened.id) ?? opened;
  const { id, isShown, isTyped } = skill;
  const [name, setName] = useState(getName(opened));
  const typed = [name.trim()];
  const { isPending, save } = usePageSave();

  const [work, setWork] = useState<Work>({
    projectIds: opened.projectIds,
    roleIds: opened.roleIds,
  });

  return (
    <EditSheet
      isBusy={isPending}
      isReady={Boolean(name.trim())}
      startsTyping={false}
      onClose={onClose}
      onRemove={
        isTyped
          ? () =>
              save({
                action: () => removePageRowAction({ id, section: "skills" }),
                onSaved: onClose,
              })
          : undefined
      }
      onSave={() =>
        save({
          action: () =>
            savePageSkillAction({ id, name: isTyped ? name.trim() : undefined, ...work }),
          onSaved: onClose,
          typed,
        })
      }
      title={
        isTyped
          ? t({
              description: "Over the fields of something somebody can do.",
              message: "Edit skill",
            })
          : name
      }
    >
      {isTyped && <SkillNameField name={name} onChange={setName} />}
      <WorkPicks onChange={setWork} work={work} />
      <ShownRow id={id} isShown={isShown} section="skills" typed={typed} />
    </EditSheet>
  );
}
