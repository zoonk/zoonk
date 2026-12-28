import { LAST_LOGIN_COOKIE, PASSKEY_HINT_COOKIE } from "@zoonk/auth/login-hints";
import { InlineScript } from "@zoonk/ui/components/inline-script";

const SCRIPT = `(function(){var c=new Map(document.cookie.split("; ").map(function(p){return p.split("=")}));var r=document.documentElement;r.setAttribute("data-last-login",c.get(${JSON.stringify(LAST_LOGIN_COOKIE)})||"");r.toggleAttribute("data-passkey",c.has(${JSON.stringify(PASSKEY_HINT_COOKIE)}))})()`;

/**
 * The login page is one file for everyone, so what this browser did before is marked on `<html>`
 * before the first paint, and CSS shows what it calls for: nothing appears late or moves.
 */
export function LoginHintScript() {
  return <InlineScript script={SCRIPT} />;
}
