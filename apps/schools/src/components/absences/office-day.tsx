import { CardFrame } from "@/components/today/card-frame";
import { getAlarms, getFamilyRequests } from "@zoonk/core/schools/absences/get-absences";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { getExtracted } from "next-intl/server";
import { FamilyRequests } from "./family-requests";

/** What waits for whoever answers for the whole school: children nobody explained, and what families asked. */
export async function OfficeDay({ schoolId }: { schoolId: string }) {
  const [t, alarms, requests] = await Promise.all([
    getExtracted(),
    getAlarms({ schoolId }),
    getFamilyRequests({ schoolId }),
  ]);

  const waiting = alarms.status === "ready" ? alarms.data.waiting + alarms.data.alarms.length : 0;

  return (
    <>
      {waiting > 0 && (
        <CardFrame slot="absences-card">
          <h2 className="flex flex-col gap-1">
            <span className="text-5xl leading-none font-semibold tracking-tight">{waiting}</span>
            <span className="text-lg font-medium">
              {t({
                description: "Beside a number: students who aren't here and nobody said why.",
                message: "not here, and nobody said why",
              })}
            </span>
          </h2>
          <EnterLink className="shrink-0" href={`/absences?school=${schoolId}`} size="lg">
            {t({ description: "[button] Opens who isn't at school.", message: "See who" })}
          </EnterLink>
        </CardFrame>
      )}
      {requests.status === "ready" && requests.data.length > 0 && (
        <FamilyRequests requests={requests.data} />
      )}
    </>
  );
}
