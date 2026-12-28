"use client";

import { PAGE_TEXT_LIMITS } from "@zoonk/core/people/profile/page-limits";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useSkillName } from "../use-skill-words";
import { LabeledField } from "./edit-sheet";
import { useOwnPage } from "./own-page-context";
import { Picks } from "./picks";
import { toWebAddress } from "./to-web-address";

export type ProjectDraft = {
  about: string;
  line: string;
  roleId: string;
  skillIds: string[];
  title: string;
  url: string;
};

function RoleSelect({
  id,
  onChange,
  value,
}: {
  id: string;
  onChange: (roleId: string) => void;
  value: string;
}) {
  const t = useExtracted();
  const { page } = useOwnPage();

  return (
    <NativeSelect
      className="w-full"
      id={id}
      onChange={(event) => onChange(event.target.value)}
      value={value}
    >
      <NativeSelectOption value="">
        {t({
          description: "The choice for something somebody made on their own, not at a job.",
          message: "On my own",
        })}
      </NativeSelectOption>
      {page.experience.flatMap(({ name, roles }) =>
        roles.map((role) => (
          <NativeSelectOption key={role.id} value={role.id}>
            {t({
              description: "One of somebody's jobs in a list to choose from.",
              message: "{title}, {place}",
              values: { place: name, title: role.title },
            })}
          </NativeSelectOption>
        )),
      )}
    </NativeSelect>
  );
}

export function ProjectFields({
  draft,
  isWrongLink,
  onChange: change,
}: {
  draft: ProjectDraft;
  isWrongLink: boolean;
  onChange: (next: Partial<ProjectDraft>) => void;
}) {
  const t = useExtracted();
  const getSkillName = useSkillName();
  const { page } = useOwnPage();

  return (
    <>
      <LabeledField
        value={draft.title}
        label={t({ description: "The field for a project's name.", message: "Title" })}
      >
        {(field) => (
          <Input
            autoComplete="off"
            {...field}
            maxLength={PAGE_TEXT_LIMITS.projectTitle}
            onChange={(event) => change({ title: event.target.value })}
            value={draft.title}
          />
        )}
      </LabeledField>
      <LabeledField
        value={draft.line}
        label={t({
          description: "The field for what a project was, in one sentence.",
          message: "In one line",
        })}
      >
        {(field) => (
          <Textarea
            className="min-h-16"
            {...field}
            maxLength={PAGE_TEXT_LIMITS.projectLine}
            onChange={(event) => change({ line: event.target.value })}
            value={draft.line}
          />
        )}
      </LabeledField>
      <LabeledField
        value={draft.about}
        label={t({
          description: "The field for the whole story of a project.",
          message: "More about it",
        })}
      >
        {(field) => (
          <Textarea
            className="min-h-28"
            {...field}
            maxLength={PAGE_TEXT_LIMITS.about}
            onChange={(event) => change({ about: event.target.value })}
            value={draft.about}
          />
        )}
      </LabeledField>
      <LabeledField
        isInvalid={isWrongLink}
        value={toWebAddress(draft.url)}
        label={t({ description: "The field for a project's web address.", message: "Link" })}
      >
        {(field) => (
          <Input
            autoCapitalize="none"
            autoComplete="off"
            {...field}
            inputMode="url"
            maxLength={PAGE_TEXT_LIMITS.url}
            onChange={(event) => change({ url: event.target.value })}
            placeholder="example.com"
            value={draft.url}
          />
        )}
      </LabeledField>
      {page.experience.length > 0 && (
        <LabeledField
          label={t({
            description: "The field for which of their jobs somebody made something at.",
            message: "Made at",
          })}
        >
          {(field) => (
            <RoleSelect
              id={field.id}
              onChange={(roleId) => change({ roleId })}
              value={draft.roleId}
            />
          )}
        </LabeledField>
      )}
      <Picks
        label={t({
          description: "Over the skills somebody used in a project of theirs.",
          message: "Skills in it",
        })}
        onChange={(skillIds) => change({ skillIds })}
        options={page.skills.map((skill) => ({ id: skill.id, name: getSkillName(skill) }))}
        picked={draft.skillIds}
      />
    </>
  );
}
