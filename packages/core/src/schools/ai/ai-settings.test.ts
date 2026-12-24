import { prisma } from "@zoonk/db";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type z } from "zod";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { type AiSettings, changeAiSettings, seeAiSettings } from "./ai-settings";
import { AI_CONSENT, mayTeacherUseAi } from "./may-use-ai";

let world: SchoolWorld;

const read = async () => {
  const answer = await world.as("principal", () =>
    askSchool(seeAiSettings, { schoolId: world.home.schoolId }),
  );

  return answer.status === "ready" ? answer.data : null;
};

const change = (sent: z.input<typeof changeAiSettings.input>["change"]) =>
  world.as("principal", () =>
    changeSchool(changeAiSettings, { change: sent, schoolId: world.home.schoolId }),
  );

const gradeOf = (settings: AiSettings | null, key: string) =>
  settings?.stages.flatMap(({ grades }) => grades).find((grade) => grade.key === key);

const mayRead = (tool: "comments" | "handwriting") =>
  workInSchool(world.home.schoolId, ({ db, school }) =>
    mayTeacherUseAi({ db, enrollmentId: world.home.enrollmentId, school, tool }),
  );

describe("a school's own say on AI", () => {
  beforeAll(async () => {
    world = await makeSchoolWorld();
  });

  beforeEach(forbidAi);

  it("starts off for every student and everything that reads about one", async () => {
    const settings = await read();
    const grades = settings?.stages.flatMap((stage) => stage.grades) ?? [];

    expect(grades.length).toBeGreaterThan(5);
    expect(new Set(grades.map(({ help }) => help))).toStrictEqual(new Set(["off"]));

    expect(settings?.tools).toStrictEqual({
      comments: false,
      handwriting: false,
      messages: true,
      plansAndTests: true,
      readAloud: false,
      writing: false,
    });
  });

  it("changes some grades and leaves the rest, one tool and leaves the others", async () => {
    await change({ grades: ["6", "7"], help: "with-teacher" });
    await change({ isOn: true, tool: "handwriting" });

    const settings = await read();

    expect(gradeOf(settings, "6")?.help).toBe("with-teacher");
    expect(gradeOf(settings, "5")?.help).toBe("off");
    expect(settings?.tools).toMatchObject({ comments: false, handwriting: true });
    await expect(mayRead("handwriting")).resolves.toBe(true);
    await expect(mayRead("comments")).resolves.toBe(false);
  });

  it("never lets a teacher's tool read a child whose family said no", async () => {
    await change({ isOn: true, tool: "handwriting" });

    const { personId } = world.home;

    await workInSchool(world.home.schoolId, ({ db }) =>
      db.schoolConsent.create({
        data: {
          answer: false,
          answeredAt: new Date(),
          answeredBy: "Maya Moss",
          personId,
          proof: {},
          purpose: AI_CONSENT,
        },
      }),
    );

    await expect(mayRead("handwriting")).resolves.toBe(false);
  });

  it("goes no further than the country, whoever asks", async () => {
    await prisma.school.update({ data: { place: "BR" }, where: { id: world.home.schoolId } });

    expect(gradeOf(await read(), "5")).toMatchObject({ help: "off", most: "off" });
    expect(gradeOf(await read(), "6")).toMatchObject({ most: "with-teacher" });

    await expect(change({ grades: ["5"], help: "with-teacher" })).resolves.toStrictEqual({
      reason: "pastTheLaw",
      status: "refused",
    });

    await expect(change({ grades: ["6"], help: "on" })).resolves.toStrictEqual({
      reason: "pastTheLaw",
      status: "refused",
    });

    await expect(read()).resolves.toMatchObject({ law: expect.stringContaining("http") });
  });
});
