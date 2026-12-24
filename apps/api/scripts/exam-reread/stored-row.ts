import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u;

function readDates(row: unknown): unknown {
  if (!isJsonObject(row)) {
    return row;
  }

  return Object.fromEntries(
    Object.entries(row).map(([column, value]) => [
      column,
      typeof value === "string" && INSTANT.test(value) ? new Date(value) : value,
    ]),
  );
}

/** A row the staff CLI printed. JSON gives its dates as text, and Prisma stores only a `Date`. */
export function storedRow<Row>() {
  return z.preprocess(readDates, z.custom<Row>());
}
