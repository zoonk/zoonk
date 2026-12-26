import { getPeopleBack } from "@/components/app/people-back";
import { Give } from "@/components/give/give";
import { FirstMonthRow } from "@/components/path/first-month-row";
import { LedPersonMenu } from "@/components/people/led-person-menu";
import { LeftPersonRecords } from "@/components/people/left-person";
import { LetBackIn } from "@/components/people/let-back-in";
import { NotInYet } from "@/components/people/not-in-yet";
import { PersonActions } from "@/components/people/person-actions";
import { PersonRole } from "@/components/people/person-role";
import { SamePeople } from "@/components/people/same-people";
import { OpenedPerson } from "@/components/results/opened-person";
import { Person, PersonFacts } from "@/components/results/person";
import { getCompanyPath } from "@/lib/company-paths";
import { getLeftPerson, getPerson, getPlace } from "@/lib/lead-reads";
import { getMyCompany } from "@/lib/my-company";
import { runsCompany } from "@/lib/places";
import { getGroups, getSamePeople } from "@/lib/reads";
import { missing } from "@/lib/ready-or-missing";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/[person]">;

async function readPerson({ params }: Pick<Props, "params">) {
  const [{ company, person: personId }, mine] = await Promise.all([params, getMyCompany(params)]);
  const seen = await getPerson({ company, personId });

  const left =
    mine && runsCompany(mine) && seen.status === "notFound"
      ? await getLeftPerson({ company, personId })
      : null;

  return { left: left?.status === "ready" ? left.data : null, mine, seen };
}

type Read = Awaited<ReturnType<typeof readPerson>>;

function PersonTitle({ name }: { name: string }) {
  return (
    <span className="flex items-center gap-3">
      <PersonAvatar className="size-7" person={{ name }} />
      {name}
    </span>
  );
}

/** Whoever left has the same page, with what the company still has of them. */
async function LeftPersonPage({
  mine,
  person,
}: {
  mine: NonNullable<Read["mine"]>;
  person: NonNullable<Read["left"]>;
}) {
  const [t, locale, back] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getPeopleBack(mine),
  ]);

  const { address, role } = mine;
  const { canComeBack, id, leftOn, name } = person;
  const leftDay = toIsoDay(leftOn);

  const href = getPathname({ href: getCompanyPath(address, "/settings/data/proof"), locale });

  return (
    <PlaceChildPage
      actions={canComeBack && <LetBackIn company={address} person={{ id, name }} size="bar" />}
      back={back}
      subtitle={t({
        description: "Under the name of somebody who left the company. {day} is a date.",
        message: "Left on {day}",
        values: {
          day: formatIsoDate({
            isoDate: leftDay,
            locale,
            role: "sentence",
            today: leftDay,
            year: "always",
          }),
        },
      })}
      title={<PersonTitle name={name} />}
    >
      <LeftPersonRecords
        company={address}
        downloadHref={`${href}?${new URLSearchParams({ person: id })}`}
        mayDelete={role === "owns"}
        person={person}
      />
    </PlaceChildPage>
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { left, seen }] = await Promise.all([getExtracted(), readPerson({ params })]);

  const name = seen.status === "ready" ? seen.data.name : left?.name;

  return { title: name ?? t({ id: "coworkers", message: "People" }) };
}

async function SeenPerson({ params }: Pick<Props, "params">) {
  const { left, mine, seen } = await readPerson({ params });

  if (mine && left) {
    return <LeftPersonPage mine={mine} person={left} />;
  }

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
          <Give
            company={address}
            from={{ people: [{ firstDay: seen.data.firstDay, id, name }] }}
            size="bar"
            today={today}
          />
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
      title={<PersonTitle name={name} />}
    >
      {place?.status === "ready" && !place.data.hasCome && (
        <NotInYet company={address} id={id} name={name} {...place.data} />
      )}
      <SamePeople company={address} openId={id} pairs={same} />
      {hasMonth && <FirstMonthRow company={address} personId={id} />}
      <Person company={address} runs={runsCompany(mine)} {...seen.data} />
      {place?.status === "ready" && <PersonRole company={address} role={place.data.role} />}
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
