import { AdminSection } from "@/components/admin-section";
import { DetailField, DetailFields } from "@/components/detail-field";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatCount, formatDate } from "@/lib/format";
import { type SchoolCustomerDetail } from "@zoonk/core/schools/staff/get-customer";
import { type SeenAdmission } from "@zoonk/core/schools/staff/read-admissions";
import { AnswerTeacherAlone, StopTeacherAlone } from "./answer-teacher-alone";
import { OfficialContact } from "./official-contact";

const DOMAIN_WORDS = {
  noAddress: "Our list has no address to compare",
  other: "Another domain than our list’s",
  same: "The same domain as our list’s",
} as const satisfies Record<SeenAdmission["domain"], string>;

function Person({
  email,
  name,
  note,
}: {
  email: string | null;
  name: string | null;
  note: string;
}) {
  return (
    <span className="flex flex-col gap-0.5">
      <span>{name}</span>
      {email && <a href={`mailto:${email}`}>{email}</a>}
      <span className="text-muted-foreground">{note}</span>
    </span>
  );
}

/** What they agreed to, in the words the page had. */
function getSentence({ isForGrownUps }: SeenAdmission): string {
  return isForGrownUps
    ? "My school lets me use Zoonk with my students."
    : "My students are 13 or older, and my school lets me use Zoonk with them.";
}

function getTitle(admission: SeenAdmission): string {
  const teacher = admission.acceptedByName ?? "A teacher";

  if (admission.approvedAt) {
    return admission.stoppedAt
      ? `${teacher}’s students could log in`
      : `${teacher}’s students can log in`;
  }

  if (admission.colleagueSaidNoAt) {
    return `The colleague ${teacher} named said it isn’t them`;
  }

  if (admission.refusedAt) {
    return `We didn’t let ${teacher}’s students in`;
  }

  return admission.stoppedAt ? `${teacher} took it back` : `Can ${teacher}’s students log in?`;
}

function getColleagueAnswer(
  { colleagueSaidNoAt, colleagueSaidYesAt }: SeenAdmission,
  dayOf: (date: Date) => string,
): string {
  if (colleagueSaidYesAt) {
    return `Said yes on ${dayOf(colleagueSaidYesAt)}`;
  }

  return colleagueSaidNoAt
    ? `Said “That’s not me” on ${dayOf(colleagueSaidNoAt)}`
    : "Hasn’t answered";
}

/** Each grade with how many classes of it there are, and those nobody logs in to. */
function Grades({ grades, isForGrownUps }: Pick<SeenAdmission, "grades" | "isForGrownUps">) {
  return (
    <span className="flex flex-col gap-0.5">
      {isForGrownUps && <span>A university: nobody’s age is asked</span>}
      {grades.map(({ classes, isOldEnough, name }) => (
        <span key={name}>
          {name}: {formatCount(classes, "class", "classes")}
          {!isOldEnough && <span className="text-muted-foreground">, too young, so no logins</span>}
        </span>
      ))}
      {grades.length === 0 && "No class yet"}
    </span>
  );
}

/** A teacher with no school behind them, and everything we have to tell whether they teach there. */
export async function TeacherAloneRequest({ customer }: { customer: SchoolCustomerDetail }) {
  const timeZone = await getAdminTimeZone();
  const dayOf = (date: Date) => formatDate(date, { timeZone });

  return customer.admissions.map((admission) => {
    const {
      acceptedAt,
      acceptedByName,
      approvedAt,
      checkNote,
      checkedBy,
      colleagueEmail,
      colleagueName,
      colleagueSaidNoAt,
      colleagueSaidYesAt,
      domain,
      email,
      grades,
      id,
      isForGrownUps,
      official,
      refusedAt,
      schoolName,
      schoolTown,
      stoppedAt,
      version,
    } = admission;

    const isOver = Boolean(colleagueSaidNoAt ?? refusedAt ?? stoppedAt);
    const teacher = acceptedByName ?? "this teacher";

    return (
      <div className="rounded-xl border px-5 pt-5 pb-3" key={id}>
        <AdminSection
          action={
            !isOver &&
            (approvedAt ? (
              <StopTeacherAlone admissionId={id} teacher={teacher} />
            ) : (
              <AnswerTeacherAlone
                admissionId={id}
                canApprove={colleagueSaidYesAt !== null}
                teacher={teacher}
              />
            ))
          }
          title={getTitle(admission)}
        >
          <DetailFields>
            <DetailField label="Teacher" mono={false}>
              <Person email={email} name={acceptedByName} note={DOMAIN_WORDS[domain]} />
            </DetailField>
            <DetailField label="Colleague" mono={false}>
              <Person
                email={colleagueEmail}
                name={colleagueName}
                note={getColleagueAnswer(admission, dayOf)}
              />
            </DetailField>
            <DetailField label="They teach at" mono={false}>
              {[schoolName, schoolTown].filter(Boolean).join(", ")}
            </DetailField>
            <DetailField label="Call to check" mono={false}>
              <OfficialContact official={official} />
            </DetailField>
            <DetailField label="Classes" mono={false}>
              <Grades grades={grades} isForGrownUps={isForGrownUps} />
            </DetailField>
            <DetailField label="They agreed to" mono={false}>
              <span className="flex flex-col gap-0.5">
                <span>“{getSentence(admission)}”</span>
                <span className="text-muted-foreground">
                  {version}
                  {acceptedAt && `, on ${dayOf(acceptedAt)}`}
                </span>
              </span>
            </DetailField>
            {checkNote && (
              <DetailField label="Our note" mono={false}>
                {[checkedBy, checkNote].filter(Boolean).join(": ")}
              </DetailField>
            )}
          </DetailFields>
        </AdminSection>
      </div>
    );
  });
}
