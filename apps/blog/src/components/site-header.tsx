import { POSTS } from "@/lib/posts";
import { SITE_LINKS, START } from "@/lib/site-links";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { SITE_URL } from "@zoonk/utils/url";
import Link from "next/link";
import { HeaderSurface } from "./header-surface";

const HEADER = { blog: "Blog", login: "Log in" };

const TONES = Object.fromEntries(POSTS.map((post) => [`/${post.id}`, post.tone]));

/** The main site's header with the blog's name beside the logo, which leads back to every post. */
export function SiteHeader() {
  return (
    <HeaderSurface tones={TONES}>
      <div className="st-wrap st-top-row">
        <Link className="st-logo blog-home" href="/">
          <ZoonkLogo />
          {HEADER.blog}
        </Link>
        <nav aria-label="Zoonk" className="st-nav">
          {SITE_LINKS.map((link) => (
            <a className="st-nav-word" href={link.href} key={link.href}>
              {link.label}
            </a>
          ))}
        </nav>
        <div className="st-acts">
          <a className="st-nav-word blog-login" href={`${SITE_URL}/login`}>
            {HEADER.login}
          </a>
          <a className="st-top-start" href={START.href}>
            {START.label}
          </a>
        </div>
      </div>
    </HeaderSurface>
  );
}
