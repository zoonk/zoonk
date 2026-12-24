"use server";

import { findSignInClass } from "@zoonk/core/schools/keys/sign-in-student";
import { type Unchecked } from "@zoonk/utils/unchecked";

const MAX_CODE = 20;

export async function findClassAction(code: Unchecked<string>) {
  return typeof code === "string" ? findSignInClass(code.slice(0, MAX_CODE)) : null;
}
