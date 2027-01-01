import { randomUUID } from "node:crypto";
import { foundRow } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeAll, describe, expect, it } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type OneSchool } from "../_test-utils/term-marks";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { seeRecipients } from "../messages/find-recipients";
import { addGuardian } from "../people/custody";
import { seePerson } from "../people/see-person";
import { countFamiliesLeft, seeClassFamilies } from "./class-families";
import { inviteFamilies } from "./invite";

const ANA = ["Ana", "Reis"] as const;
const EVE = ["Eve", "Holt"] as const;
const LEO = ["Leo", "Cruz"] as const;
const ROSA = ["Rosa", "Reis"] as const;
const OLAF = ["Olaf", "Holt"] as const;
const IVAN = ["Ivan", "Holt"] as const;

describe("the families of a class", { timeout: 60_000 }, () => {
  let school: OneSchool;

  beforeAll(async () => {
    const rosa = await userFixture({ name: "Rosa Reis" });

    school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [ANA, EVE, LEO], subjects: ["math"] }],
      families: [
        {
          children: [{ maySee: true, name: ANA }],
          email: rosa.email,
          name: ROSA,
          relation: "mother",
        },
        { children: [{ maySee: true, name: EVE }], name: OLAF, relation: "father" },
        { children: [{ maySee: false, name: EVE }], name: IVAN, relation: "uncle" },
      ],
    });
  }, 60_000);

  const readClass = async () => {
    const answer = await askSchool(seeClassFamilies, { classId: school.classId("6A") });
    const students = answer.status === "ready" ? answer.data : [];
    return Object.fromEntries(students.map(({ adults, name }) => [name, adults]));
  };

  const countLeft = () => askSchool(countFamiliesLeft, { schoolId: school.schoolId });

  it("leaves no student out, and says who's in, who was invited and who has nobody", async () => {
    await school.signIn();

    await expect(readClass()).resolves.toMatchObject({
      "Ana Reis": [{ isIn: true, name: "Rosa Reis" }],
      // Nobody hears here that another adult may not see her.
      "Eve Holt": [{ hasContact: false, isIn: false, name: "Olaf Holt", until: null }],
      "Leo Cruz": [],
    });

    await expect(countLeft()).resolves.toMatchObject({
      data: [{ name: "6A", notIn: 2, withoutAdult: 1 }],
    });

    await changeSchool(inviteFamilies, {
      classId: school.classId("6A"),
      inPerson: true,
      isNew: false,
      personIds: [school.personId(OLAF)],
    });

    await expect(readClass()).resolves.toMatchObject({
      "Eve Holt": [{ isIn: false, until: expect.any(String) }],
    });
  });

  it("offers to write only where somebody gets it, from the moment an adult is added with an email", async () => {
    await school.signInAgain();
    const personId = school.personId(LEO);
    const classId = school.classId("6A");

    const readHears = async () => {
      const [person, recipients] = await Promise.all([
        askSchool(seePerson, { personId }),
        askSchool(seeRecipients, { classId }),
      ]);

      return {
        onList:
          recipients.status === "ready" &&
          recipients.data.students.find((student) => student.personId === personId)?.adults,
        onPage: person.status === "ready" && person.data.student.hears,
      };
    };

    await expect(readHears()).resolves.toStrictEqual({ onList: [], onPage: [] });

    const addDora = (address: string) => ({
      adult: { contact: { address }, familyName: "Cruz", givenName: "Dora" },
      getsMessages: true,
      mayPickUp: false,
      maySee: true,
      personId,
      relation: "mother",
    });

    // An address nobody can read adds nobody.
    await expect(changeSchool(addGuardian, addDora("dora at home"))).resolves.toMatchObject({
      reason: "unreadable",
      status: "refused",
    });

    const address = `${randomUUID()}@example.com`;
    await changeSchool(addGuardian, addDora(address));

    await expect(readHears()).resolves.toStrictEqual({
      onList: ["Dora Cruz"],
      onPage: ["Dora Cruz"],
    });

    // The history says whose messages now go where.
    const { after } = await school.within((db) =>
      db.query.schoolHistories
        .findFirst({ orderBy: { createdAt: "desc" }, where: { capability: "addGuardian" } })
        .then(foundRow),
    );

    expect(after).toMatchObject({ contact: { address, channel: "email" } });
  });
});
