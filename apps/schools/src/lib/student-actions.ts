"use server";

import { typedAddressSchema } from "@zoonk/core/schools/access/typed-address-schema";
import { findSignInClass } from "@zoonk/core/schools/keys/sign-in-student";
import { askAtStudentDoor } from "@zoonk/core/schools/keys/student-door";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

const MAX_CODE = 20;

export async function findClassAction(code: Unchecked<string>) {
  return typeof code === "string" ? findSignInClass(code.slice(0, MAX_CODE)) : null;
}

export async function askStudentCodeAction(sent: Unchecked<z.input<typeof typedAddressSchema>>) {
  const parsed = typedAddressSchema.safeParse(sent);
  return parsed.success ? askAtStudentDoor(parsed.data) : { status: "unreadable" as const };
}
