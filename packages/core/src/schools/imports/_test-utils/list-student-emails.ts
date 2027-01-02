import { type SchoolsDb } from "../../access/in-schools";

/** Whose each student's own address is: "Ana ana@uni.example". */
export async function listStudentEmails(client: SchoolsDb): Promise<string[]> {
  const rows = await client.query.studentEmails.findMany({
    columns: { address: true },
    orderBy: { address: "asc" },
    with: { person: { columns: { givenName: true } } },
  });

  return rows.map(({ address, person }) => `${person.givenName} ${address}`);
}
