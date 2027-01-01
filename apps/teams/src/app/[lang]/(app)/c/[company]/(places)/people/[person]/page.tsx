import { getPeopleBack } from "@/components/app/people-back";
import { toFacePerson } from "@/components/look/to-face-person";
import { GiveCourse } from "@/components/people/give-course";
import { InvitedLine } from "@/components/people/invited-line";
import { LeftPersonRecords } from "@/components/people/left-person";
import { LetBackIn } from "@/components/people/let-back-in";
import { PersonHead, PersonPlaces } from "@/components/people/person-head";
import { PersonMenu } from "@/components/people/person-menu";
import { TheirCertificates } from "@/components/people/their-certificates";
import { TheirCovers } from "@/components/people/their-covers";
import { TheirRoad } from "@/components/people/their-road";
import { findMyStop } from "@/components/people/their-stops";
import { OpenedPerson } from "@/components/results/opened-person";
import { getCompanyPath } from "@/lib/company-paths";
import { getLeftPerson, getPerson, getPlace } from "@/lib/lead-reads";
import { getMyCompany } from "@/lib/my-company";
import { getFirstMonth } from "@/lib/my-paths";
import { runsCompany } from "@/lib/places";
import { getGroups } from "@/lib/reads";
import { missing } from "@/lib/ready-or-missing";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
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
      header={
        <PersonHead face={person} name={name}>
          <p className="text-muted-foreground">
            {t({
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
          </p>
        </PersonHead>
      }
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

  const { address, color } = mine;
  const { firstDay, groups, hasMonth, id, isAway, name, today } = seen.data;
  const runs = runsCompany(mine);

  const [read, teams, seenMonth, back] = await Promise.all([
    runs ? getPlace({ company: address, personId: id }) : null,
    runs ? getGroups(address) : [],
    hasMonth ? getFirstMonth({ company: address, personId: id }) : null,
    getPeopleBack(mine),
  ]);

  const place = read?.status === "ready" ? read.data : null;
  const month = seenMonth?.status === "ready" && !seenMonth.data.isOver ? seenMonth.data : null;

  return (
    <PlaceChildPage
      actions={
        <>
          <GiveCourse
            company={address}
            from={{ people: [{ firstDay, id, name }] }}
            isMain={!month || !findMyStop(month)}
            today={today}
          />
          <PersonMenu
            company={address}
            month={month}
            person={{ groups, id, isAway, name }}
            place={place}
            teams={teams}
          />
        </>
      }
      back={back}
      header={
        <PersonHead face={toFacePerson(seen.data)} name={name}>
          <PersonPlaces company={address} lastDay={place?.lastDay ?? null} {...seen.data} />
          {place?.invitation && !place.hasCome && <InvitedLine invitation={place.invitation} />}
        </PersonHead>
      }
    >
      {month && <TheirRoad company={address} month={month} face={toFacePerson(seen.data)} />}
      <TheirCovers color={color} company={address} month={month} person={seen.data} runs={runs} />
      <TheirCertificates company={address} person={seen.data} />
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
