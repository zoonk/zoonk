import { getKindPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { getCertificateUrl } from "@/lib/training/certificate-url";
import { getTrainingHours } from "@zoonk/core/schools/training/get-training";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { formatDuration } from "@zoonk/utils/duration";
import { getExtracted } from "next-intl/server";
import { CertificateRow } from "./certificate-row";

const SECONDS_PER_MINUTE = 60;

function SchoolRow({ hours, name }: { hours: string; name: string }) {
  return (
    <ListRow>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{name}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>{hours}</ListRowTrailing>
      </ListRowBody>
    </ListRow>
  );
}

/**
 * How long a school's teachers learned in the last year, or each school's of a town. Of one teacher it says
 * what they finished and nothing else.
 */
export async function TrainingHours({
  isPart = false,
  schoolId,
}: {
  /** Under a school's other things, where none goes unsaid. */
  isPart?: boolean;
  schoolId: string;
}) {
  const [t, locale, answer] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getTrainingHours({ schoolId }),
  ]);

  if (answer.status !== "ready") {
    return null;
  }

  const { finished, isTown, schools } = answer.data;
  const minutes = schools.reduce((sum, school) => sum + school.minutes, 0);

  const withHours = schools.filter((school) => school.minutes > 0);

  const say = (count: number) =>
    formatDuration({ locale, totalSeconds: count * SECONDS_PER_MINUTE });

  if (minutes === 0) {
    return isPart ? null : (
      <CoverShelf>
        <SchoolCover
          ground="unwritten"
          picture={getKindPicture("training")}
          title={t({
            description: "No teacher of a school took a course in the last year.",
            message: "Nobody took a course yet",
          })}
        />
      </CoverShelf>
    );
  }

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>
          {t({
            description: "The courses a school's teachers took, and for how long.",
            message: "Last 12 months",
          })}
        </PageSectionTitle>
        <PageSectionDetail>{say(minutes)}</PageSectionDetail>
      </PageSectionHeader>
      {(isTown || finished.length > 0) && (
        <ListGroup as="ul">
          {isTown
            ? withHours.map((school) => (
                <li key={school.id}>
                  <SchoolRow hours={say(school.minutes)} name={school.name} />
                </li>
              ))
            : finished.map((one) => (
                <li key={one.code}>
                  <CertificateRow
                    detail={one.title}
                    href={getCertificateUrl(one.code)}
                    minutes={one.minutes}
                    title={one.name}
                  />
                </li>
              ))}
        </ListGroup>
      )}
    </PageSection>
  );
}
