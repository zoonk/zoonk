import { type seeProgress } from "@zoonk/core/teams/results/see-progress";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowNumber,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type SeenProgress = z.output<typeof seeProgress.output>;
/** An order, no numbers, and never who. `action` is for the hardest. */
export function HardSubjects({
  action,
  hard,
}: Pick<SeenProgress, "hard"> & { action?: React.ReactNode }) {
  const t = useExtracted();

  return hard.length > 0 ? (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>
          {t({
            description:
              "Title over the subjects most people who took a course get wrong at first.",
            message: "What’s hard",
          })}
        </PageSectionTitle>
        <span className="text-muted-foreground text-sm">
          {t({
            description: "When what's hard for a team is counted again: each Monday.",
            message: "New on Mondays",
          })}
        </span>
      </PageSectionHeader>
      <ListGroup as="ol">
        {hard.map((subject, index) => (
          <li key={subject}>
            <ListRow className="items-center">
              <ListRowNumber>{index + 1}</ListRowNumber>
              <ListRowContent>
                <ListRowTitle>{subject}</ListRowTitle>
              </ListRowContent>
              {index === 0 && action && <div className="py-1">{action}</div>}
            </ListRow>
          </li>
        ))}
      </ListGroup>
    </PageSection>
  ) : null;
}

/** Only for five people or more, in the step most of them said. */
export function Helped({ helped }: Pick<SeenProgress, "helped">) {
  const t = useExtracted();

  const words = {
    nearly: t({
      description:
        "How many people said a course helped them at work, in words and never a number.",
      message: "About half said it helped at work",
    }),
    notYet: t({
      description:
        "How many people said a course helped them at work, in words and never a number.",
      message: "Few said it helped at work",
    }),
    yes: t({
      description:
        "How many people said a course helped them at work, in words and never a number.",
      message: "Most said it helped at work",
    }),
  };

  return helped ? <p className="text-muted-foreground text-sm">{words[helped]}</p> : null;
}

const FIRST_SAID = 5;

function SaidRows({ said }: Pick<SeenProgress, "said">) {
  return (
    <ListGroup as="ul">
      {said.map((words) => (
        <li key={words}>
          <ListRow>
            <ListRowContent>
              <ListRowTitle className="font-normal wrap-anywhere whitespace-pre-line">
                {words}
              </ListRowTitle>
            </ListRowContent>
          </ListRow>
        </li>
      ))}
    </ListGroup>
  );
}

/** In no order and with no name or day. */
export function Said({ said }: Pick<SeenProgress, "said">) {
  const t = useExtracted();

  return said.length > 0 ? (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Title over what people wrote about a course when it ended, with no names.",
          message: "What would make it better",
        })}
      </PageSectionTitle>
      <SaidRows said={said.slice(0, FIRST_SAID)} />
      {said.length > FIRST_SAID && (
        <QuietDisclosure
          label={t("{count, plural, one {# more} other {# more}}", {
            count: said.length - FIRST_SAID,
          })}
        >
          <SaidRows said={said.slice(FIRST_SAID)} />
        </QuietDisclosure>
      )}
    </PageSection>
  ) : null;
}
