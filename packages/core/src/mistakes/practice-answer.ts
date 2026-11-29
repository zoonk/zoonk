import { DbNull } from "@zoonk/db";

export const NOT_MISTAKE_PRACTICE = { answer: { equals: DbNull, path: ["practiceMistakeId"] } };
