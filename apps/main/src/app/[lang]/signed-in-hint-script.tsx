import { SESSION_HINT, SESSION_HINT_COOKIE } from "@zoonk/auth/session-hint";
import { InlineScript } from "@zoonk/ui/components/inline-script";

const SIGNED_IN = `${SESSION_HINT_COOKIE}=${SESSION_HINT}`;

export function SignedInHintScript() {
  return (
    <InlineScript
      script={`document.documentElement.toggleAttribute("data-signed-in",document.cookie.split("; ").includes(${JSON.stringify(SIGNED_IN)}))`}
    />
  );
}
