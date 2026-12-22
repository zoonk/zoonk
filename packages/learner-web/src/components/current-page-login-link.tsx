"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { DocumentLink, PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { useSearchParams } from "next/navigation";
import { type ComponentProps, type ComponentType, Suspense } from "react";
import { usePathname } from "../i18n/navigation";
import { getLoginPath } from "../lib/auth/login-href";

type AnchorProps = ComponentProps<"a">;
type Anchor = ComponentType<AnchorProps>;
type LoginLinkProps = Omit<ComponentProps<typeof PendingLink>, "href">;

function CurrentPageLink({ link: Link, ...props }: AnchorProps & { link: Anchor }) {
  const locale = useAppLocale();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const next = { pathname, query: searchParams.toString() };

  return <Link {...props} href={getLoginPath({ locale, next })} />;
}

function LoginLink({ link: Link, ...props }: AnchorProps & { link: Anchor }) {
  const locale = useAppLocale();

  return (
    <Suspense fallback={<Link {...props} href={getLoginPath({ locale })} />}>
      <CurrentPageLink {...props} link={Link} />
    </Suspense>
  );
}

export function CurrentPageLoginLink(props: LoginLinkProps) {
  return <LoginLink {...props} link={PendingLink} />;
}

/**
 * The same link as a bare anchor, for `EnterLink`, which draws its content: the `href` it's given
 * gives way to the login that comes back to this page.
 */
export function CurrentPageLoginAnchor(props: AnchorProps) {
  return <LoginLink {...props} link={DocumentLink} />;
}
