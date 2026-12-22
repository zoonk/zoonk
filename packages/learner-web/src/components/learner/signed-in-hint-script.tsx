import { SESSION_HINT, SESSION_HINT_COOKIE } from "@zoonk/auth/session-hint";
import { InlineScript } from "@zoonk/ui/components/inline-script";
import { SIGNED_IN_ATTRIBUTE } from "../../lib/learner/session-hint";

const SIGNED_IN = `${SESSION_HINT_COOKIE}=${SESSION_HINT}`;

export function SignedInHintScript() {
  return (
    <InlineScript
      script={`document.documentElement.toggleAttribute(${JSON.stringify(SIGNED_IN_ATTRIBUTE)},document.cookie.split("; ").includes(${JSON.stringify(SIGNED_IN)}))`}
    />
  );
}
