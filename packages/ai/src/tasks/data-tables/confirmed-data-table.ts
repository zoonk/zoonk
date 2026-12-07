import { z } from "zod";

/**
 * A cell of an official table that code rebuilt from the fetched artifact (a CSV, a JSON record, an
 * HTML or office table cell). `printed` is the cell as published; `value` is null when the cell is
 * missing or suppressed, which is never drawn as zero, or when a published category is in `printed`.
 */
export const dataObservationSchema = z.object({
  /** The column header when the table has several measures or periods; null for one column. */
  column: z.string().nullable(),
  id: z.string(),
  printed: z.string(),
  row: z.string(),
  status: z.enum(["value", "missing", "suppressed"]),
  value: z.number().nullable(),
});

/**
 * An official table confirmed once and shared by every lesson, set and question that shows it.
 * Its publication, population and period each appear in text fetched from the official domains,
 * and its labels are in the publisher's language (`language`).
 */
export const confirmedDataTableSchema = z.object({
  geography: z.string().nullable(),
  id: z.string(),
  language: z.string(),
  measure: z.string(),
  observations: z.array(dataObservationSchema).min(2),
  period: z.string(),
  population: z.string().nullable(),
  publication: z.string(),
  publisher: z.string(),
  sourceHash: z.string(),
  sourceId: z.string(),
  title: z.string(),
  unit: z.string().nullable(),
  /** The official page a learner opens from the caption. */
  url: z.url({ protocol: /^https?$/u }),
});

export type DataObservation = z.infer<typeof dataObservationSchema>;
export type ConfirmedDataTable = z.infer<typeof confirmedDataTableSchema>;
