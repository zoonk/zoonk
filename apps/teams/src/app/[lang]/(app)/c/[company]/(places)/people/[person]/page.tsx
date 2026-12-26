import { getPeopleBack } from "@/components/app/people-back";
import { Give } from "@/components/give/give";
import { FirstMonthRow } from "@/components/path/first-month-row";
import { LedPersonMenu } from "@/components/people/led-person-menu";
import { NotInYet } from "@/components/people/not-in-yet";
import { PersonActions } from "@/components/people/person-actions";
import { SamePeople } from "@/components/people/same-people";
import { OpenedPerson } from "@/components/results/opened-person";
import { Person, PersonFacts } from "@/components/results/person";
import { getPerson, getPlace } from "@/lib/lead-reads";
import { getMyCompany } from "@/lib/my-company";
import { runsCompany } from "@/lib/places";
import { getGroups, getSamePeople } from "@/lib/reads";
import { missing } from "@/lib/ready-or-missing";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/[person]">;

async function readPerson({ params }: Pick<Props, "params">) {
  const [{ company, person: personId }, mine] = await Promise.all([params, getMyCompany(params)]);
  return { mine, seen: await getPerson({ company, personId }) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { seen }] = await Promise.all([getExtracted(), readPerson({ params })]);

  return {
    title: seen.status === "ready" ? seen.data.name : t({ id: "coworkers", message: "People" }),
  };
}

async function SeenPerson({ params }: Pick<Props, "params">) {
  const { mine, seen } = await readPerson({ params });

  if (!mine || seen.status !== "ready") {
    return missing();
  }

  const { address } = mine;
  const { hasMonth, id, isAway, name, today } = seen.data;

  const [place, teams, same] = runsCompany(mine)
    ? await Promise.all([
        getPlace({ company: address, personId: id }),
        getGroups(address),
        getSamePeople({ company: address, personId: id }),
      ])
    : [null, [], []];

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
      subtitle={
        <PersonFacts
          company={address}
          lastDay={place?.status === "ready" ? place.data.lastDay : null}
          {...seen.data}
        />
      }
      title={
        <span className="flex items-center gap-3">
          <PersonAvatar className="size-7" person={{ name }} />
          {name}
        </span>
      }
    >
      {place?.status === "ready" && !place.data.hasCome && (
        <NotInYet company={address} name={name} {...place.data} />
      )}
      <SamePeople company={address} openId={id} pairs={same} />
      {hasMonth && <FirstMonthRow company={address} personId={id} />}
      <Person company={address} runs={runsCompany(mine)} {...seen.data} />
      <OpenedPerson company={address} personId={id} />
    </PlaceChildPage>
  );
}

export default function PersonPage({ params }: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <SeenPerson params={params} />
    </Suspense>
  );
}
