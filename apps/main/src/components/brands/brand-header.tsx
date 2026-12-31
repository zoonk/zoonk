import { type BrandProfile } from "@zoonk/core/brands/directory/contract";
import { BrandMark } from "@zoonk/learner-web/brands/brand-mark";
import { CompanyLinks, ProfileLink } from "@zoonk/learner-web/profile/profile-facts";
import { PROFILE_MARK_CLASS, ProfileHeader } from "@zoonk/learner-web/profile/profile-header";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { BRANDS_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";

/** Who wrote the courses of a company that has no part in them, and how it can take the page over. */
async function UnclaimedFacts({ hasCourses }: { hasCourses: boolean }) {
  const t = await getExtracted();

  return (
    <>
      {hasCourses && (
        <span className="flex items-center gap-1.5">
          <ZoonkLogo aria-hidden="true" className="size-3.5" />
          {t({
            description:
              "On the page of a brand that has no part in it: Zoonk wrote the courses. “Zoonk” is our name.",
            message: "Courses by Zoonk",
          })}
        </span>
      )}
      <a className="soft-link hit-area-nearest relative" href={BRANDS_URL}>
        {t({
          description:
            "[claim-company] On the page of a brand nobody claimed, to someone who works there. It opens how to take the page over.",
          message: "Is this your company?",
        })}
      </a>
    </>
  );
}

export function BrandHeader({ brand }: { brand: BrandProfile }) {
  const { domain, isClaimed, links } = brand;

  return (
    <ProfileHeader
      facts={
        (domain || links.length > 0 || !isClaimed) && (
          <>
            {domain && (
              <ProfileLink globe href={`https://${domain}`}>
                {domain}
              </ProfileLink>
            )}
            <CompanyLinks links={links} />
            {!isClaimed && <UnclaimedFacts hasCourses={brand.allCourses.length > 0} />}
          </>
        )
      }
      isVerified={brand.isVerified}
      line={brand.line}
      mark={<BrandMark brand={brand} className={PROFILE_MARK_CLASS} />}
      name={brand.name}
    />
  );
}
