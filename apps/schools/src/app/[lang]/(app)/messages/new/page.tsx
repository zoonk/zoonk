import { SignInGate } from "@/components/app/sign-in-gate";
import { NewMessage } from "@/components/messages/new-message";
import { NobodyToWrite } from "@/components/messages/nobody-to-write";
import { WhoIsItFor } from "@/components/messages/who-is-it-for";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getStudentPath } from "@/lib/school-paths";
import { getClasses } from "@zoonk/core/schools/classes/get-classes";
import { getRecipients, getTalks } from "@zoonk/core/schools/messages/get-messages";
import { getMyAreas, getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted, getFormatter } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

const MOST_RECENT = 4;

type Props = PageProps<"/[lang]/messages/new">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "[button] Writes to families.", message: "New message" }) };
}

const toOne = (value: string | string[] | undefined) =>
  typeof value === "string" && isUuid(value) ? value : null;

/** With nobody named yet, that's the whole page. */
async function AskWho({
  back,
  mine,
}: {
  back: { href: string; label: string };
  mine: NonNullable<Awaited<ReturnType<typeof getMySchools>>>;
}) {
  const school = mine.kind === "adult" ? mine.current : null;

  const [t, areas] = await Promise.all([
    getExtracted(),
    school ? getMyAreas({ schoolId: school.id }) : null,
  ]);

  if (!school?.keepsRecords || areas?.messages !== "change") {
    notFound();
  }

  const [classes, talks] = await Promise.all([getClasses({ schoolId: school.id }), getTalks()]);

  const talked = (talks.status === "ready" ? talks.data : []).flatMap(
    ({ children, id, name, relation, schoolId, withId }) =>
      name && withId && schoolId === school.id ? [{ children, id, name, relation, withId }] : [],
  );

  // Each once, by the newest of their talks.
  const recent = talked.filter(
    ({ withId }, index) => talked.findIndex((one) => one.withId === withId) === index,
  );

  return (
    <PlaceChildPage
      back={back}
      className="gap-7"
      measure="column"
      title={t({
        description: "Asks a teacher whose families a message goes to.",
        message: "Which families?",
      })}
    >
      <WhoIsItFor
        classes={
          classes.status === "ready"
            ? classes.data.classes.map(({ id, name }) => ({ id, name }))
            : []
        }
        recent={recent.slice(0, MOST_RECENT)}
        school={school}
        toWholeSchool={areas.contacts === "change"}
      />
    </PlaceChildPage>
  );
}

/** Every way in names whom it's for: one family by its adults' names, a class, or the whole school. */
async function Writing({ searchParams }: Pick<Props, "searchParams">) {
  const [t, format, { class: asked, for: forPerson, school, welcome }, mine] = await Promise.all([
    getExtracted(),
    getFormatter(),
    searchParams,
    getMySchools(),
  ]);

  const classId = toOne(asked);
  const schoolId = toOne(school);

  const page = {
    back: { href: "/messages", label: t("Messages") },
    className: "gap-8",
    measure: "column" as const,
    title: t({ description: "[button] Writes to families.", message: "New message" }),
  };

  if (!mine) {
    return (
      <PlaceChildPage {...page}>
        <SignInGate next="/messages" />
      </PlaceChildPage>
    );
  }

  if (!classId) {
    const areas = schoolId ? await getMyAreas({ schoolId }) : {};

    if (!schoolId) {
      return <AskWho back={page.back} mine={mine} />;
    }

    return areas.messages === "change" ? (
      <PlaceChildPage
        {...page}
        title={t({
          description: "A message goes to every family of the school.",
          message: "Whole school",
        })}
      >
        <NewMessage classId={null} recipients={null} schoolId={schoolId} />
      </PlaceChildPage>
    ) : (
      notFound()
    );
  }

  const recipients = readyOrMissing(await getRecipients({ classId }));
  const forPersonId = toOne(forPerson);

  if (!forPersonId) {
    return (
      <PlaceChildPage {...page}>
        <NewMessage classId={classId} recipients={recipients} schoolId={recipients.schoolId} />
      </PlaceChildPage>
    );
  }

  // Somebody who left the class since has their family's talk, and nothing new to get from it.
  const student =
    recipients.students.find(({ personId }) => personId === forPersonId) ?? notFound();

  const { className } = recipients;
  const back = { href: getStudentPath(forPersonId), label: student.name };

  if (student.adults.length === 0) {
    const areas = await getMyAreas({ schoolId: recipients.schoolId });

    return (
      <PlaceChildPage {...page} back={back} subtitle={className} title={student.name}>
        <NobodyToWrite canAdd={areas.contacts === "change"} />
      </PlaceChildPage>
    );
  }

  return (
    <PlaceChildPage
      {...page}
      back={back}
      subtitle={`${student.name} · ${className}`}
      title={format.list(student.adults)}
    >
      <NewMessage
        classId={classId}
        forPersonId={forPersonId}
        recipients={recipients}
        schoolId={recipients.schoolId}
        startsWith={
          welcome
            ? t({
                description:
                  "A message a school may send the family of a new student. {name} is the student and {className} the class.",
                message:
                  "Welcome! {name} is in {className} from now on. Write to me here whenever you need to.",
                values: { className, name: student.name },
              })
            : undefined
        }
      />
    </PlaceChildPage>
  );
}

export default async function NewMessagePage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPage
          back={{ href: "/messages", label: t("Messages") }}
          className="gap-8"
          measure="column"
          title={<PendingTitle />}
        >
          <div aria-hidden="true" className="flex flex-col gap-6">
            <Skeleton className="h-10 w-72 max-w-full rounded-lg" />
            <Skeleton className="h-36 rounded-2xl" />
          </div>
        </PlaceChildPage>
      }
    >
      <Writing searchParams={searchParams} />
    </Suspense>
  );
}
