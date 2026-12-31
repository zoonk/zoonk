import { type TabName, listTabs } from "@/lib/tabs";
import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { cn } from "@zoonk/ui/lib/utils";
import { PersonPhoto } from "@zoonk/ui/patterns/person-page/person-photo";
import { SocialLinks } from "@zoonk/ui/patterns/person-page/social-links";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { SITE_URL } from "@zoonk/utils/url";
import { MailIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PageLink } from "./page-link";
import { TabLinks } from "./tab-links";

const EDGES = "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8";

function ContactLink({ contact }: { contact: string | null }) {
  const t = useExtracted();

  if (!contact) {
    return null;
  }

  return (
    <a
      className="bg-primary text-primary-foreground hover:bg-primary/80 focus-visible:ring-ring/50 hit-area press text-compact relative ml-auto flex min-h-7.5 shrink-0 items-center gap-1 rounded-md pr-2.5 pl-2 font-medium outline-none focus-visible:ring-[3px]"
      href={contact}
    >
      <MailIcon aria-hidden="true" className="size-4" />
      {t({
        description: "On somebody's own page: writes to them, by email or where they like.",
        message: "Contact",
      })}
    </a>
  );
}

function Footer({ person }: { person: PublicPerson }) {
  const t = useExtracted();
  const zoonk = person.language === DEFAULT_LOCALE ? SITE_URL : `${SITE_URL}/${person.language}`;

  return (
    <footer
      className={`${EDGES} text-muted-foreground text-compact *:hit-area *:hover:text-foreground flex items-center gap-6 pb-8 *:relative`}
    >
      <a
        aria-label={t({
          description: "The small Zoonk mark at the foot of somebody's own page.",
          message: "Made with Zoonk",
        })}
        href={zoonk}
      >
        <ZoonkLogo className="size-4" />
      </a>
      <a href={`${zoonk}/privacy`}>
        {t({
          description: "[policy-link] A public footer link to Zoonk’s privacy policy.",
          message: "Privacy",
        })}
      </a>
      <a href={`${zoonk}/terms`}>{t("Terms")}</a>
    </footer>
  );
}

/** What every page of theirs shares: their name and pages in the bar, and their work under it. */
export function PersonFrame({
  children,
  current,
  hasNameUnder = false,
  person,
}: {
  children: React.ReactNode;
  current: TabName | null;
  /** The page's own title is their name, so the bar has the photo alone. */
  hasNameUnder?: boolean;
  person: PublicPerson;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className={`${EDGES} flex h-16 shrink-0 items-center gap-6`}>
        <PageLink
          className="focus-visible:ring-ring/50 hit-area relative flex min-w-0 items-center gap-2.5 rounded-sm outline-none focus-visible:ring-[3px]"
          href="/"
        >
          <PersonPhoto name={person.name} photo={person.photoUrl} />
          <span
            className={cn(
              "truncate text-sm font-semibold tracking-tight",
              hasNameUnder && "sr-only",
            )}
          >
            {person.name}
          </span>
        </PageLink>
        <TabLinks
          className="hidden lg:block"
          current={current}
          name={person.name}
          tabs={listTabs(person)}
        />
        <ContactLink contact={person.contact} />
      </header>
      <main className={`${EDGES} flex-1 pb-16`}>{children}</main>
      <Footer person={person} />
    </div>
  );
}

/** A phone's bar has no room for them, so they sit over the page they change. */
export function PhoneTabs({ current, person }: { current: TabName | null; person: PublicPerson }) {
  return (
    <TabLinks
      className="-mx-4 -mt-2 scrollbar-none overflow-x-auto px-1.5 pt-2 pb-6 lg:hidden"
      current={current}
      name={person.name}
      tabs={listTabs(person)}
    />
  );
}

/** The same on every tab, so going between them moves nothing over the page they change. */
export function PersonTop({
  children,
  current,
  person,
}: {
  children: React.ReactNode;
  current: TabName | null;
  person: PublicPerson;
}) {
  return (
    <PersonFrame current={current} hasNameUnder={!person.line} person={person}>
      <div className="flex flex-col gap-3 pt-5 pb-6 lg:pt-10 lg:pb-12">
        <h1 className="long-words max-w-3xl text-2xl font-semibold tracking-tight text-balance">
          {person.line ?? person.name}
        </h1>
        {(person.place || person.links.length > 0) && (
          <div className="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-2 text-sm lg:text-base">
            {person.place && <span>{person.place}</span>}
            {person.links.length > 0 && <SocialLinks links={person.links.map(({ url }) => url)} />}
          </div>
        )}
      </div>
      <PhoneTabs current={current} person={person} />
      {children}
    </PersonFrame>
  );
}
