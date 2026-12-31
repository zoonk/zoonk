import { SignInGate } from "@/components/app/sign-in-gate";
import { FirstTestRows } from "@/components/student/first-test-rows";
import { SeatBeside } from "@/components/student/seat-beside";
import { getClassKeysPath } from "@/lib/class-paths";
import { getNewMessagePath } from "@/lib/family-paths";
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
import { KeyRoundIcon, MessageCircleIcon, UserIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/joining/[enrollmentId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("New student") };
}

async function Newcomer({ params }: Props) {
  const [t, locale, { enrollmentId }] = await Promise.all([getExtracted(), getAppLocale(), params]);

  if (!isUuid(enrollmentId)) {
    notFound();
  }

  const answer = await getNewcomer({ enrollmentId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getNewcomerPath(enrollmentId)} />;
  }

  if (answer.status !== "ready") {
    notFound();
  }

  const {
    beside,
    classId,
    className,
    classmates,
    firstTests,
    languages,
    maySeeKeys,
    mayWriteFamily,
    name,
    personId,
    startsOn,
  } = answer.data;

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
        <FirstTestRows
          enrollmentId={enrollmentId}
          firstTests={firstTests}
          languages={languages}
          name={name.short}
        />
        {mayWriteFamily && (
          <ListRowLink href={`${getNewMessagePath({ classId, personId })}&welcome=1`}>
            <ListRowIcon>
              <MessageCircleIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("Welcome their family")}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        )}
        {maySeeKeys && (
          <ListRowLink href={getClassKeysPath(classId)}>
            <ListRowIcon>
              <KeyRoundIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("How students log in")}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        )}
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
