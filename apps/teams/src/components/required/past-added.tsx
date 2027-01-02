"use client";

import { useChange } from "@/components/use-change";
import { undoPastTrainingAction } from "@/lib/actions/required-actions";
import { getRequiredPath } from "@/lib/required-paths";
import { type readPastTraining } from "@zoonk/core/teams/proof/past-training";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { CorrectRecord } from "./correct-record";
import { useTakenWords } from "./past-kind";
import { LeftOut } from "./past-left-out";
import { useFewFirst } from "./use-few-first";

type List = z.output<typeof readPastTraining.output>;

/** Gone once it can't be taken back. While a law asks for what's on it, only a record can be corrected. */
function TakeBack({ company, list: { id, undo } }: { company: string; list: List }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();

  const lawAsks = t({
    description:
      "Under the records a list of old training brought, each with a button to correct it. The list can't be taken back, since a law may ask to see one of them.",
    message: "A law may still ask for some of these, so the list stays. Correct one that’s wrong.",
  });

  if (undo === "over") {
    return null;
  }

  return undo === "lawAsks" ? (
    <p className="text-muted-foreground text-sm">{lawAsks}</p>
  ) : (
    <div>
      <Button
        busy={pending}
        onClick={() =>
          change(() => undoPastTrainingAction({ company, input: { listId: id } }), {
            onReady: () => router.push(getRequiredPath(company)),
            refusals: {
              lawAsks,
              tooLate: t({
                description: "A list of past training can be taken back for 30 days only.",
                message: "It’s been over 30 days, so these records stay.",
              }),
            },
          })
        }
        size="lg"
        variant="outline"
      >
        {t({
          description: "A button. Takes back a whole list of past training that was added.",
          message: "Take this list back",
        })}
      </Button>
    </div>
  );
}

type Added = List["records"][number];

function AddedRecords({
  company,
  records,
  title,
  today,
}: Pick<Added, "records" | "title"> & { company: string; today: string }) {
  const toWords = useTakenWords();
  const { button, shown } = useFewFirst(records);

  return (
    <PageSection>
      <PageSectionTitle>{title}</PageSectionTitle>
      <ListGroup>
        {shown.map((record) => (
          <ListRow className="items-center" key={record.id}>
            <ListRowContent>
              <ListRowTitle>{record.name}</ListRowTitle>
              <ListRowDescription>{toWords(record)}</ListRowDescription>
            </ListRowContent>
            <CorrectRecord
              company={company}
              record={{
                ...record,
                jobTitle: null,
                minutes: null,
                source: "beforeZoonk",
                taught: null,
              }}
              today={today}
            />
          </ListRow>
        ))}
      </ListGroup>
      {button}
    </PageSection>
  );
}

/** What came of a list, each record with what corrects it. */
export function PastAdded({ company, list }: { company: string; list: List }) {
  return (
    <>
      {list.records.map((added) => (
        <AddedRecords {...added} company={company} key={added.id} today={list.today} />
      ))}
      <LeftOut {...list} />
      <TakeBack company={company} list={list} />
    </>
  );
}
