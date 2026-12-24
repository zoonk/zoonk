import { getPeopleBack } from "@/components/app/people-back";
import { Give } from "@/components/give/give";
import { FirstMonthRow } from "@/components/path/first-month-row";
import { LedPersonMenu } from "@/components/people/led-person-menu";
import { PersonActions } from "@/components/people/person-actions";
import { OpenedPerson } from "@/components/results/opened-person";
import { Person, PersonFacts } from "@/components/results/person";
import { getPerson, getPlace } from "@/lib/lead-reads";
import { getMyCompany } from "@/lib/my-company";
import { hasSettings } from "@/lib/places";
import { getGroups } from "@/lib/reads";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/[person]">;

async function readPerson({ params }: Pick<Props, "params">) {
  const [{ company, person: personId }, mine] = await Promise.all([params, getMyCompany(params)]);
  return { mine, seen: await getPerson({ company, personId }) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { seen }] = await Promise.all([getExtracted(), readPerson({ params })]);
  return { title: seen.status === "ready" ? seen.data.name : t("People") };
}

async function SeenPerson({ params }: Pick<Props, "params">) {
  const { mine, seen } = await readPerson({ params });

  if (!mine || seen.status !== "ready") {
    notFound();
  }

  const { address } = mine;
  const { hasMonth, id, isAway, name, today } = seen.data;

  const [place, teams] = hasSettings(mine)
    ? await Promise.all([getPlace({ company: address, personId: id }), getGroups(address)])
    : [null, []];

  return (
    <PlaceChildPage
      actions={
        <>
          <Give company={address} from={{ people: [{ id, name }] }} size="bar" today={today} />
          {place?.status === "ready" ? (
            <PersonActions
              company={address}
              person={{ ...place.data, groups: seen.data.groups, id, isAway, name }}
              teams={teams}
            />
          ) : (
            <LedPersonMenu company={address} person={{ id, isAway, name }} />
          )}
        </>
      }
      back={await getPeopleBack(mine)}
      className="gap-9"
      subtitle={
        <PersonFacts
          company={address}
          lastDay={place?.status === "ready" ? place.data.lastDay : null}
          {...seen.data}
        />
      }
      title={
        <span className="flex items-center gap-4">
          <PersonAvatar className="size-11" person={{ name }} size="default" />
          {name}
        </span>
      }
    >
      {hasMonth && <FirstMonthRow company={address} personId={id} />}
      <Person company={address} runs={hasSettings(mine)} {...seen.data} />
      <OpenedPerson company={address} personId={id} />
    </PlaceChildPage>
  );
}

async function PersonOnTheirWay({ params }: Pick<Props, "params">) {
  const mine = await getMyCompany(params);

  return (
    mine && (
      <PlaceChildPage back={await getPeopleBack(mine)} title={<PendingTitle />}>
        <RowsSkeleton />
      </PlaceChildPage>
    )
  );
}

export default function PersonPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <Suspense fallback={null}>
          <PersonOnTheirWay params={params} />
        </Suspense>
      }
    >
      <SeenPerson params={params} />
    </Suspense>
  );
}
