import { LAST_LOGIN_COOKIE } from "@zoonk/auth/last-login";
import { InlineScript } from "@zoonk/ui/components/inline-script";

const SCRIPT = `(function(){var c=new Map(document.cookie.split("; ").map(function(p){return p.split("=")}));var r=document.documentElement;r.setAttribute("data-last-login",c.get(${JSON.stringify(LAST_LOGIN_COOKIE)})||"");r.toggleAttribute("data-passkeys","PublicKeyCredential" in window)})()`;

/**
 * The login page is one file for everyone, so how this browser last logged in, and whether it takes
 * passkeys, is marked on `<html>` before the first paint: CSS shows it, and nothing moves.
 */
export function LoginHintScript() {
  return <InlineScript script={SCRIPT} />;
}
