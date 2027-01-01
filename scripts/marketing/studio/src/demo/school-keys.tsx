"use client";

import { ClassWays } from "@/components/keys/class-ways";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useExtracted } from "next-intl";
import { SchoolApp } from "./school-app";
import { CLASS_ID, CLASS_NAME, toId, useCast } from "./school-data";

const CODE = "K7M2QP";
/** Who logs in with an email of their own. */
const WITH_EMAIL = 9;

/** The code for the board, each student's card and their own email. */
export function ClassKeys() {
  const t = useExtracted("schoolDemo");
  const { look, students } = useCast();

  return (
    <SchoolApp at="/classes">
      <PlaceChildPage back={{ href: "#", label: CLASS_NAME }} title={t("How students log in")}>
        <ClassWays
          classId={CLASS_ID}
          keys={{
            addsEmails: false,
            className: CLASS_NAME,
            code: CODE,
            missing: null,
            school: { ...look, id: toId(1), place: "" },
            students: students.map((name, index) => ({
              emails: [],
              enrollmentId: toId(index + 100),
              hasEmail: index < WITH_EMAIL,
              isLockedOut: false,
              name,
              number: index + 1,
              personId: toId(index + 200),
              way: "card" as const,
            })),
          }}
        />
      </PlaceChildPage>
    </SchoolApp>
  );
}
