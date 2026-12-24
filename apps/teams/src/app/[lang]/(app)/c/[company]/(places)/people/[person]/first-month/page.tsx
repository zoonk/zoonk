import { getPeopleBack } from "@/components/app/people-back";
import { FirstMonth } from "@/components/path/first-month";
import { LedPersonMenu } from "@/components/people/led-person-menu";
import { OpenedPerson } from "@/components/results/opened-person";
import { AwayUntil } from "@/components/results/person";
import { getFirstName } from "@/lib/first-name";
import { getMyCompany } from "@/lib/my-company";
import { getFirstMonth } from "@/lib/my-paths";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/[person]/first-month">;

async function readMonth({ params }: Pick<Props, "params">) {
  const [{ company, person: personId }, mine] = await Promise.all([params, getMyCompany(params)]);
  return { mine, seen: await getFirstMonth({ company, personId }) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { seen }] = await Promise.all([getExtracted(), readMonth({ params })]);

  return {
    title:
      seen.status === "ready"
        ? t({
            description: "Title of a new person's page, for whoever leads them. {name} is them.",
            message: "{name}’s first month",
            values: { name: getFirstName(seen.data.name) },
          })
        : t("People"),
  };
}

async function SeenMonth({ params }: Pick<Props, "params">) {
  const [t, { mine, seen }] = await Promise.all([getExtracted(), readMonth({ params })]);

  if (!mine || seen.status !== "ready") {
    notFound();
  }

  const { address } = mine;
  const { awayUntil, id, isAway, me, name, today } = seen.data;
  const firstName = getFirstName(name);

  return (
    <PlaceChildPage
      actions={<LedPersonMenu company={address} person={{ id, isAway, name }} />}
      back={await getPeopleBack(mine)}
      className="gap-9"
      subtitle={isAway && <AwayUntil awayUntil={awayUntil} today={today} />}
      title={
        <span className="flex items-center gap-4">
          <PersonAvatar className="size-11" person={{ name }} size="default" />
          {t({
            description: "Title of a new person's page, for whoever leads them. {name} is them.",
            message: "{name}’s first month",
            values: { name: firstName },
          })}
        </span>
      }
    >
      <FirstMonth company={address} firstName={firstName} me={me} month={seen.data} />
      <OpenedPerson company={address} personId={id} />
    </PlaceChildPage>
  );
}

async function MonthOnItsWay({ params }: Pick<Props, "params">) {
  const mine = await getMyCompany(params);

  return (
    mine && (
      <PlaceChildPage back={await getPeopleBack(mine)} title={<PendingTitle />}>
        <RowsSkeleton />
      </PlaceChildPage>
    )
  );
}

export default function FirstMonthPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <Suspense fallback={null}>
          <MonthOnItsWay params={params} />
        </Suspense>
      }
    >
      <SeenMonth params={params} />
    </Suspense>
  );
}
