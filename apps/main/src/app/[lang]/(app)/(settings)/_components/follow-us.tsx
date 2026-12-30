import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SheetRow } from "@zoonk/learn/_components/sheet-row";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { BLOG_LINK } from "@zoonk/learner-web/lib/menu";
import { buttonVariants } from "@zoonk/ui/components/button";
import { SOCIAL_ICONS } from "@zoonk/ui/components/social-icons";
import { cn } from "@zoonk/ui/lib/utils";
import { getSocialProfiles } from "@zoonk/utils/social-profiles";
import { AtSignIcon, ExternalLinkIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

const FOLLOW_US_ID = "follow-us";

async function getFollowPlaces() {
  const t = await getExtracted();
  const locale = await getAppLocale();

  return [
    { ...BLOG_LINK, label: t("Blog"), name: "blog" },
    ...getSocialProfiles(locale).map((profile) => ({
      ...profile,
      icon: SOCIAL_ICONS[profile.name],
    })),
  ];
}

/** The places as icons, for the settings aside. */
export async function FollowUs() {
  const t = await getExtracted();
  const socials = await getFollowPlaces();

  return (
    <PageSection aria-labelledby={FOLLOW_US_ID}>
      <PageSectionHeader>
        <PageSectionTitle id={FOLLOW_US_ID}>{t("Follow us")}</PageSectionTitle>
      </PageSectionHeader>

      {/* Rows that wrap share the icons evenly, so none is left alone on a row of its own. */}
      <div className="@container">
        <ul className="-mx-1.5 -my-1 grid w-fit grid-cols-5 gap-x-2 gap-y-1 py-1 @md:grid-cols-10 @md:gap-x-3">
          {socials.map((social) => (
            <li className="shrink-0" key={social.name}>
              <a
                className={cn(
                  buttonVariants({ size: "icon-sm", variant: "ghost" }),
                  "text-muted-foreground hover:text-foreground",
                )}
                href={social.url}
                rel="noopener noreferrer"
                target="_blank"
                title={social.label}
              >
                <social.icon aria-hidden="true" className="size-4" />
                <span className="sr-only">{social.label}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </PageSection>
  );
}

type FollowPlace = Awaited<ReturnType<typeof getFollowPlaces>>[number];

function FollowPlaceRow({ place }: { place: FollowPlace }) {
  return (
    <a
      className={LIST_ROW_INTERACTIVE_CLASS}
      href={place.url}
      rel="noopener noreferrer"
      target="_blank"
    >
      <ListRowLeading>
        <place.icon aria-hidden="true" />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{place.label}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>
          <ExternalLinkIcon aria-hidden="true" className="size-4" />
        </ListRowTrailing>
      </ListRowBody>
    </a>
  );
}

/** One row with how many places there are, opening a sheet that names each of them. */
export async function FollowZoonkRow() {
  const t = await getExtracted();
  const places = await getFollowPlaces();

  return (
    <ListGroup>
      <SheetRow
        icon={<AtSignIcon aria-hidden="true" />}
        title={t({
          description:
            "A row on the Help page that opens the list of Zoonk's blog and social media profiles.",
          message: "Follow Zoonk",
        })}
        trailing={t({
          description:
            "At the end of the Follow Zoonk row on the Help page: how many blog and social media profiles it lists.",
          message: "{count, plural, one {# place} other {# places}}",
          values: { count: places.length },
        })}
      >
        <ListGroup>
          {places.map((place) => (
            <FollowPlaceRow key={place.name} place={place} />
          ))}
        </ListGroup>
      </SheetRow>
    </ListGroup>
  );
}
