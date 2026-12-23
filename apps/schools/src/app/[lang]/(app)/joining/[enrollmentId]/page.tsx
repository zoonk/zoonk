import { NotHere } from "@/components/app/not-here";
import { SignInGate } from "@/components/app/sign-in-gate";
import { SeatBeside } from "@/components/student/seat-beside";
import { getNewcomerPath, getStudentPath } from "@/lib/school-paths";
import { getNewcomer } from "@zoonk/core/schools/day/get-day";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { isUuid } from "@zoonk/utils/uuid";
import { UserIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/joining/[enrollmentId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("New student") };
}

async function Newcomer({ params }: Props) {
  const [t, locale, { enrollmentId }] = await Promise.all([getExtracted(), getAppLocale(), params]);

  if (!isUuid(enrollmentId)) {
    return <NotHere />;
  }

  const answer = await getNewcomer({ enrollmentId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getNewcomerPath(enrollmentId)} />;
  }

  if (answer.status !== "ready") {
    return <NotHere />;
  }

  const { beside, className, classmates, name, personId, startsOn } = answer.data;

  return (
    <PlaceChildPage
      back={{ href: "/today", label: t("Today") }}
      subtitle={formatIsoDate({ isoDate: startsOn, locale, today: startsOn, weekday: true })}
      title={t({
        description: "{name} is a new student and {className} the class.",
        message: "{name} joins {className}",
        values: { className, name: name.short },
      })}
    >
      <ListGroup>
        <SeatBeside beside={beside} classmates={classmates} enrollmentId={enrollmentId} />
        <ListRowLink href={getStudentPath(personId)}>
          <ListRowIcon>
            <UserIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{name.full}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      </ListGroup>
    </PlaceChildPage>
  );
}

export default async function NewcomerPage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPage back={{ href: "/today", label: t("Today") }} title={<PendingTitle />}>
          {null}
        </PlaceChildPage>
      }
    >
      <Newcomer {...props} />
    </Suspense>
  );
}
