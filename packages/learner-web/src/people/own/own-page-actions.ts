"use server";

import {
  type LinkInput,
  type NewInterest,
  type NewLink,
  type NewProject,
  type NewRole,
  type NewSkill,
  type PageDetailsInput,
  type PageOrderInput,
  type PageSection,
  type PageVisibilityInput,
  linkInputSchema,
  newInterestSchema,
  newLinkSchema,
  newProjectSchema,
  newRoleSchema,
  newSkillSchema,
  pageDetailsInputSchema,
  pageOrderInputSchema,
  pageVisibilityInputSchema,
} from "@zoonk/core/people/profile/inputs";
import { addPageInterest, savePageInterest } from "@zoonk/core/people/profile/interests";
import { addPageLink, savePageLink } from "@zoonk/core/people/profile/links";
import { orderPageRows } from "@zoonk/core/people/profile/order";
import { addPageProject, savePageProject } from "@zoonk/core/people/profile/projects";
import { removePageRow } from "@zoonk/core/people/profile/remove";
import { addPageRole, savePageRole } from "@zoonk/core/people/profile/roles";
import { saveOwnPageDetails } from "@zoonk/core/people/profile/save-details";
import { addPageSkill, savePageSkill } from "@zoonk/core/people/profile/skills";
import { setPageVisibility } from "@zoonk/core/people/profile/visibility";
import { type OwnPageWriteResult } from "@zoonk/core/people/profile/write-result";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { logRefusedInput } from "../../lib/refused-input";
import { FAILED, type OwnPageOutcome, toOutcome } from "./own-page-outcome";

/** Every change is an action, so the page it lands on is drawn again with what was saved. */
async function change<Input>({
  action,
  input,
  schema,
  write,
}: {
  action: string;
  input: unknown;
  schema: z.ZodType<Input>;
  write: (input: Input) => Promise<OwnPageWriteResult>;
}): Promise<OwnPageOutcome> {
  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput(action, parsed.error);
    return FAILED;
  }

  return toOutcome(await write(parsed.data));
}

/** `isNew` adds it under the id the client made; otherwise it's the one with that id. */
type Saved<Row> = { isNew: boolean; row: Row };

export async function savePageDetailsAction(input: Unchecked<PageDetailsInput>) {
  return change({
    action: "savePageDetailsAction",
    input,
    schema: pageDetailsInputSchema,
    write: saveOwnPageDetails,
  });
}

export async function savePageRoleAction(input: Unchecked<Saved<NewRole>>) {
  return change({
    action: "savePageRoleAction",
    input,
    schema: z.object({ isNew: z.boolean(), row: newRoleSchema }),
    write: ({ isNew, row }) => {
      const { id, ...role } = row;
      return isNew ? addPageRole(row) : savePageRole({ id, input: role });
    },
  });
}

export async function savePageProjectAction(input: Unchecked<Saved<NewProject>>) {
  return change({
    action: "savePageProjectAction",
    input,
    schema: z.object({ isNew: z.boolean(), row: newProjectSchema }),
    write: ({ isNew, row }) => {
      const { id, ...project } = row;
      return isNew ? addPageProject(row) : savePageProject({ id, input: project });
    },
  });
}

export async function addPageSkillAction(input: Unchecked<NewSkill>) {
  return change({
    action: "addPageSkillAction",
    input,
    schema: newSkillSchema,
    write: addPageSkill,
  });
}

export async function savePageSkillAction(
  input: Unchecked<{ id: string; name?: string; projectIds: string[]; roleIds: string[] }>,
) {
  return change({
    action: "savePageSkillAction",
    input,
    schema: newSkillSchema.partial({ name: true }),
    write: ({ id, ...skill }) => savePageSkill({ id, input: skill }),
  });
}

export async function savePageInterestAction(input: Unchecked<Saved<NewInterest>>) {
  return change({
    action: "savePageInterestAction",
    input,
    schema: z.object({ isNew: z.boolean(), row: newInterestSchema }),
    write: ({ isNew, row }) => {
      const { id, ...interest } = row;
      return isNew ? addPageInterest(row) : savePageInterest({ id, input: interest });
    },
  });
}

export async function savePageLinkAction(input: Unchecked<Saved<NewLink & LinkInput>>) {
  return change({
    action: "savePageLinkAction",
    input,
    schema: z.object({ isNew: z.boolean(), row: newLinkSchema }),
    write: ({ isNew, row }) => {
      const { id, ...link } = row;
      return isNew ? addPageLink(row) : savePageLink({ id, input: linkInputSchema.parse(link) });
    },
  });
}

export async function setPageVisibilityAction(input: Unchecked<PageVisibilityInput>) {
  return change({
    action: "setPageVisibilityAction",
    input,
    schema: pageVisibilityInputSchema,
    write: setPageVisibility,
  });
}

export async function orderPageRowsAction(input: Unchecked<PageOrderInput>) {
  return change({
    action: "orderPageRowsAction",
    input,
    schema: pageOrderInputSchema,
    write: orderPageRows,
  });
}

export async function removePageRowAction(input: Unchecked<{ id: string; section: PageSection }>) {
  return change({
    action: "removePageRowAction",
    input,
    schema: z.object({
      id: uuidSchema(),
      section: z.enum(["interests", "links", "projects", "roles", "skills"]),
    }),
    write: removePageRow,
  });
}
