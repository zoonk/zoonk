import { prisma } from "@zoonk/db";
import { getString } from "@zoonk/utils/json";
import { APIError, createAuthMiddleware } from "better-auth/api";
import {
  DISPOSABLE_EMAIL_ERROR_CODE,
  DISPOSABLE_EMAIL_ERROR_MESSAGE,
} from "./email-signup-contract";

function disposableEmailError() {
  return new APIError("BAD_REQUEST", {
    code: DISPOSABLE_EMAIL_ERROR_CODE,
    message: DISPOSABLE_EMAIL_ERROR_MESSAGE,
  });
}

async function isDisposable(email: string) {
  const { isDisposableEmail } = await import("./disposable-email");
  return isDisposableEmail(email);
}

export async function assertSignUpEmailAllowed(email: string) {
  if (await isDisposable(email)) {
    throw disposableEmailError();
  }
}

export const validateEmailBeforeOTP = createAuthMiddleware(async (context) => {
  if (context.path !== "/email-otp/send-verification-otp") {
    return;
  }

  const email = getString(context.body, "email");

  if (getString(context.body, "type") !== "sign-in" || !email || !(await isDisposable(email))) {
    return;
  }

  const user = await prisma.orm.public.User.where({ email: email.toLowerCase() }).first();

  if (!user) {
    throw disposableEmailError();
  }
});
