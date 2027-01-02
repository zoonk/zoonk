import { SignInGate } from "@/components/app/sign-in-gate";

/** In place of what only signed-in people see, for whoever's session ended. With none, `page-routes.ts` shows it first. */
export default function Unauthorized() {
  return <SignInGate />;
}
