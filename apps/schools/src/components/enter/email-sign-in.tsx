"use client";

import { sendStudentCode } from "@/lib/enter/enter-requests";
import { askStudentCodeAction } from "@/lib/student-actions";
import { type DoorSchool } from "@zoonk/core/schools/keys/student-door";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type CodeProblem } from "../family/family-code";
import { StepPage } from "../setup/step-page";
import { AddressDoor, type AskedCode, TypedCodeStep } from "./address-door";
import { AdultHere, useAdultHere } from "./adult-here";
import { DeviceStep } from "./device-step";
import { type EnterProblem, useEnter } from "./use-enter";

/** For somebody who studies at more than one, once their code was right. */
function SchoolStep({
  isEntering,
  onPicked,
  schools,
}: {
  isEntering: boolean;
  onPicked: (schoolId: string) => void;
  schools: readonly DoorSchool[];
}) {
  const t = useExtracted();

  return (
    <StepPage title={t("Which school?")}>
      <ListGroup aria-busy={isEntering}>
        {schools.map(({ color, crestUrl, id, name }) => (
          <ListRowButton disabled={isEntering} key={id} onClick={() => onPicked(id)}>
            <ListRowLeading>
              <CompanyMark className="size-7" color={color} logo={crestUrl} name={name} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{name}</ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        ))}
      </ListGroup>
    </StepPage>
  );
}

type Problem = EnterProblem | "tooMany";

function toCodeProblem(problem: Problem | null): CodeProblem | null {
  return problem === null || problem === "gone" || problem === "wrong" || problem === "tooMany"
    ? problem
    : "failed";
}

function StudentTypedCode({ onIn, ...asked }: AskedCode) {
  const [problem, setProblem] = useState<Problem | null>(null);
  const [schools, setSchools] = useState<readonly DoorSchool[]>([]);
  /** The right code, which goes along with each answer it asked for. */
  const [code, setCode] = useState("");
  const [schoolId, setSchoolId] = useState<string | null>(null);
  const { enter, isEntering } = useEnter({ onStatus: setProblem });

  const send = (given: { code: string; isSharedDevice?: boolean; schoolId: string | null }) =>
    enter(async () => {
      const answer = await sendStudentCode({ isSharedDevice: null, ...asked.asked, ...given });

      if (answer?.status === "pickSchool") {
        setSchools(answer.schools);
      } else if (answer?.status === "ready") {
        onIn();
      }

      return answer;
    });

  if (problem === "pickSchool") {
    return (
      <SchoolStep
        isEntering={isEntering}
        onPicked={(picked) => {
          setSchoolId(picked);
          send({ code, schoolId: picked });
        }}
        schools={schools}
      />
    );
  }

  if (problem === "askDevice") {
    return (
      <DeviceStep
        isEntering={isEntering}
        onPicked={(isSharedDevice) => send({ code, isSharedDevice, schoolId })}
      />
    );
  }

  return (
    <TypedCodeStep
      {...asked}
      isChecking={isEntering}
      onTyped={(typed) => {
        setCode(typed);
        send({ code: typed, schoolId });
      }}
      problem={toCodeProblem(problem)}
      setProblem={(next) => setProblem(next === "notFound" ? "failed" : next)}
    />
  );
}

/** An older student's way in: the email their school wrote for them, and the code sent there. */
export function EmailSignIn({ adult: signedIn }: { adult: string | null }) {
  const t = useExtracted();
  const router = useRouter();
  const { adult, onEnded } = useAdultHere(signedIn);

  return adult ? (
    <AdultHere name={adult} onEnded={onEnded} />
  ) : (
    <AddressDoor
      ask={askStudentCodeAction}
      code={StudentTypedCode}
      keptAs="zoonk-student-asked"
      onBack={() => router.push("/student")}
      picture="message"
      title={t("What’s your email?")}
    />
  );
}
