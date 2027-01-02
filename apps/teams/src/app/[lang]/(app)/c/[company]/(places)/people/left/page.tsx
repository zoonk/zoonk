import { EmptyPlace } from "@/components/app/empty-place";
import { getPeopleBack } from "@/components/app/people-back";
import { LeftRows } from "@/components/people/who-left";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyPlace } from "@/lib/my-company";
import { getWhoLeft } from "@/lib/reads";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { buttonVariants } from "@zoonk/ui/components/button";
import { UsersIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/left">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "Title over whoever left a company.", message: "Left" }) };
}

function toText(value: string[] | string | undefined): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

async function EverybodyWhoLeft({ params, searchParams }: Props) {
  const [t, company, query] = await Promise.all([
    getExtracted(),
    getMyPlace({ params, place: "people" }),
    searchParams,
  ]);

  const { address } = company;
  const search = toText(query.search);

  const { next, people, today } = await getWhoLeft({
    after: toText(query.after),
    company: address,
    search,
  });

  const more = new URLSearchParams({ ...(search && { search }), ...(next && { after: next }) });

  return (
    <PlaceChildPage
      back={await getPeopleBack(company)}
      title={t({ description: "Title over whoever left a company.", message: "Left" })}
    >
      {people.length > 0 ? (
        <LeftRows company={address} people={people} today={today} />
      ) : (
        <EmptyPlace icon={UsersIcon} title={t("Nobody here yet")} />
      )}
      {next && (
        <LearnLink
          className={buttonVariants({ className: "self-start", variant: "outline" })}
          href={`${getCompanyPath(address, "/people/left")}?${more}`}
        >
          {t({
            description: "[navigation-action] Leads to the next people of a long list.",
            message: "Next",
          })}
        </LearnLink>
      )}
    </PlaceChildPage>
  );
}

export default function WhoLeftPage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <EverybodyWhoLeft {...props} />
    </Suspense>
  );
}
