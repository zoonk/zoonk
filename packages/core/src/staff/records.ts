import { asc, count, desc } from "@zoonk/db";
import { staffCountSchema, staffGetSchema, staffGroupSchema, staffListSchema } from "./input";
import {
  requireStaffModel,
  staffGroupColumn,
  staffId,
  staffOrder,
  staffSelect,
  staffSum,
  staffTable,
  staffWhere,
} from "./query";
import { staffRead, staffTransaction } from "./read";
import { serializeStaffValue } from "./serialize";

export function getStaffRecord(input: unknown) {
  return staffRead<{ record: unknown }, ReturnType<typeof staffGetSchema.parse>>({
    call: { verb: "get" },
    input,
    run: async (parsed) => {
      const model = requireStaffModel(parsed.model);
      const where = staffId({ id: parsed.id, model });

      const [record] = await staffTransaction((client) =>
        client
          .select(staffSelect({ fields: parsed.fields, model }))
          .from(staffTable(model))
          .where(where),
      );

      if (!record) {
        return { message: `No ${model.name} with that id.`, rows: 0, status: "notFound" };
      }

      return { data: { record: serializeStaffValue(record) }, rows: 1 };
    },
    schema: staffGetSchema,
  });
}

export function listStaffRecords(input: unknown) {
  return staffRead({
    call: { verb: "list" },
    input,
    run: async (parsed) => {
      const model = requireStaffModel(parsed.model);
      const where = staffWhere({ filters: parsed.where, model });
      const orderBy = staffOrder({ model, orderBy: parsed.orderBy });

      const records = await staffTransaction((client) =>
        client
          .select(staffSelect({ fields: parsed.fields, model }))
          .from(staffTable(model))
          .where(where)
          .orderBy(...orderBy)
          .limit(parsed.limit + 1)
          .offset(parsed.offset),
      );

      return {
        data: {
          hasMore: records.length > parsed.limit,
          records: serializeStaffValue(records.slice(0, parsed.limit)),
        },
        rows: Math.min(records.length, parsed.limit),
      };
    },
    schema: staffListSchema,
  });
}

export function countStaffRecords(input: unknown) {
  return staffRead<{ count: number; sum?: unknown }, ReturnType<typeof staffCountSchema.parse>>({
    call: { verb: "count" },
    input,
    run: async (parsed) => {
      const model = requireStaffModel(parsed.model);
      const where = staffWhere({ filters: parsed.where, model });

      const { sum: name } = parsed;

      if (!name) {
        const total = await staffTransaction((client) => client.$count(staffTable(model), where));
        return { data: { count: total }, rows: total };
      }

      const [totals] = await staffTransaction((client) =>
        client
          .select({ count: count(), sum: staffSum({ model, name }) })
          .from(staffTable(model))
          .where(where),
      );

      const total = totals?.count ?? 0;
      return { data: { count: total, sum: serializeStaffValue(totals?.sum ?? null) }, rows: total };
    },
    schema: staffCountSchema,
  });
}

/** How many records match per value of one field, the largest groups first. */
export function groupStaffRecords(input: unknown) {
  return staffRead({
    call: { verb: "group" },
    input,
    run: async (parsed) => {
      const model = requireStaffModel(parsed.model);
      const where = staffWhere({ filters: parsed.where, model });

      const column = staffGroupColumn({ by: parsed.by, model });

      const groups = await staffTransaction((client) =>
        client
          .select({
            count: count(),
            ...(parsed.sum && { sum: staffSum({ model, name: parsed.sum }) }),
            value: column,
          })
          .from(staffTable(model))
          .where(where)
          .groupBy(column)
          .orderBy(desc(count()), asc(column))
          .limit(parsed.limit + 1)
          .offset(parsed.offset),
      );

      return {
        data: {
          groups: serializeStaffValue(groups.slice(0, parsed.limit)),
          hasMore: groups.length > parsed.limit,
        },
        rows: Math.min(groups.length, parsed.limit),
      };
    },
    schema: staffGroupSchema,
  });
}
