import "server-only";
import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { findMovedPage } from "@zoonk/core/people/public/find-moved-page";
import { getPublicPerson } from "@zoonk/core/people/public/get-public-person";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";
import { getPersonHref } from "@zoonk/learner-web/people/person-href";
import {
  type PersonTab,
  getPersonTabPath,
  listPersonTabs,
} from "@zoonk/learner-web/people/person-tab-list";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";

export type PersonParams = Promise<{ lang: string; username: string }>;

export async function readPerson(params: PersonParams) {
  const { lang, username } = await params;

  return {
    language: getSupportedLocaleFromLanguage(lang),
    person: await getPublicPerson(username),
  };
}

/** Sends whoever used a name somebody left, such as from a printed code, to the one they go by now. */
export async function followMovedPerson(params: PersonParams): Promise<void> {
  const { lang, username } = await params;
  const moved = await findMovedPage(username);

  if (moved) {
    permanentRedirect({ href: getPersonHref(moved), locale: lang });
  }
}

/**
 * The tab a page's address asks for, or the first one with something in it for the page itself. The
 * first has no address of its own, and one with nothing in it isn't there, so both lead to the page.
 */
export function openPersonTab({
  asked,
  language,
  person,
}: {
  asked: PersonTab | null;
  language: string;
  person: PublicPerson;
}): PersonTab | null {
  const tabs = listPersonTabs(person);

  if (!asked) {
    return tabs[0] ?? null;
  }

  if (!tabs.includes(asked) || !getPersonTabPath({ tab: asked, tabs })) {
    permanentRedirect({ href: getPersonHref(person.username), locale: language });
  }

  return asked;
}
