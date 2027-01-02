"use client";

import { TextField } from "@/components/app/text-field";
import { useClassPick } from "@/components/people/class-fields";
import { NameFields } from "@/components/people/name-fields";
import { usePersonReasons } from "@/components/people/use-person-reasons";
import { useLocalName } from "@/components/setup/use-local-name";
import { addStudentAction } from "@/lib/people-actions";
import { getStudentPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type ClassChoice } from "@zoonk/core/schools/people/class-choices";
import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useTodayInZone } from "@zoonk/learn/_utils/iso-date";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ClassCircle } from "../look/class-circle";

const NO_OTHERS: readonly string[] = [];
const CIRCLE = 64;
const FORM_ID = "add-student";

type Picking = ReturnType<typeof useClassPick>;

/** Every class as a circle to press, and the grade only when the class doesn't say it. */
function PickClass({ classes, pick }: { classes: readonly ClassChoice[]; pick: Picking }) {
  const t = useExtracted();
  const toName = useLocalName(NO_OTHERS);

  return (
    <div className="flex flex-col gap-8">
      <ul className="flex flex-wrap gap-4">
        {classes.map(({ id, name }) => (
          <li key={id}>
            <button
              aria-pressed={id === pick.classId}
              className="focus-visible:ring-ring/50 press block rounded-full outline-none focus-visible:ring-[3px]"
              onClick={() => pick.pickClass(id)}
              type="button"
            >
              <ClassCircle
                name={name}
                size={CIRCLE}
                state={id === pick.classId ? "picked" : "plain"}
              />
            </button>
          </li>
        ))}
      </ul>
      {pick.asks && (
        <fieldset className="flex flex-col gap-3">
          <legend className="text-base font-semibold">{t("Grade")}</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {pick.grades.map(({ key, name }) => (
              <Button
                aria-pressed={pick.gradeKey === key}
                key={key}
                onClick={() => pick.pickGrade(key)}
                size="lg"
                type="button"
                variant={pick.gradeKey === key ? "secondary" : "outline"}
              >
                {toName(name)}
              </Button>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}

/** One more student, a question at a time: their name, and then their class. */
export function AddStudent({
  classes,
  school,
  startsIn,
}: {
  classes: readonly ClassChoice[];
  school: Pick<MySchool, "id" | "keepsRecords" | "timeZone">;
  startsIn?: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const today = useTodayInZone(school.timeZone);
  const { change, pending } = useChange(usePersonReasons());
  const [givenName, setGivenName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [isNamed, setIsNamed] = useState(false);
  const [startsOn, setStartsOn] = useState(today);
  const pick = useClassPick({ classes, startsIn });
  const name = givenName.trim();

  const add = () =>
    change(
      () =>
        addStudentAction({
          classId: pick.classId,
          facts: { familyName: familyName.trim() || null, givenName },
          gradeKey: pick.gradeKey,
          schoolId: school.id,
          startsOn,
        }),
      {
        onDone: ({ personId }) => {
          showSuccessToast(t("{name} is in", { name }));

          // Their family, birth date and health are next, on the same enrollment form.
          router.push(
            school.keepsRecords
              ? getStudentPath(personId)
              : `/people/students?class=${pick.classId}`,
          );
        },
      },
    );

  return (
    <PlaceChildPage
      back={{
        href: "/people/add",
        label: t({
          description: "Asks whom somebody adds to a school.",
          message: "Who are you adding?",
        }),
      }}
      bar={
        <BottomBar>
          <EnterButton
            busy={pending}
            disabled={isNamed ? !pick.isReady : name === ""}
            form={FORM_ID}
            type="submit"
          >
            {isNamed
              ? t({
                  description: "[button] Adds a new student to a class.",
                  message: "Add {name} to {class}",
                  values: { class: pick.className, name },
                })
              : t("Continue")}
          </EnterButton>
        </BottomBar>
      }
      measure="column"
      title={
        isNamed
          ? t({
              description: "Asks which class a new student goes into.",
              message: "Which class is {name} in?",
              values: { name },
            })
          : t({
              description: "Asks the name of a new student.",
              message: "What’s the student’s name?",
            })
      }
    >
      <form
        className="flex flex-col gap-8"
        id={FORM_ID}
        onSubmit={(event) => {
          event.preventDefault();

          if (isNamed) {
            add();
          } else {
            setIsNamed(true);
          }
        }}
      >
        {isNamed ? (
          <>
            <PickClass classes={classes} pick={pick} />
            <div className="max-w-56">
              <TextField
                label={t("Starts")}
                onChange={setStartsOn}
                required
                type="date"
                value={startsOn}
              />
            </div>
          </>
        ) : (
          <div className="flex max-w-md flex-col gap-5">
            <NameFields
              family={school.keepsRecords ? { onChange: setFamilyName, value: familyName } : null}
              given={{ onChange: setGivenName, value: givenName }}
            />
          </div>
        )}
      </form>
    </PlaceChildPage>
  );
}
