import { staffCountSchema, staffGetSchema, staffGroupSchema, staffListSchema } from "./input";
import {
  requireStaffModel,
  staffGroupBy,
  staffId,
  staffOrder,
  staffSelect,
  staffSum,
  staffWhere,
} from "./query";
import { countStaffRows, groupStaffRows, readStaffRows } from "./query-rows";
import { staffRead, staffTransaction } from "./read";
import { serializeStaffValue } from "./serialize";

export function getStaffRecord(input: unknown) {
  return staffRead<{ record: unknown }, ReturnType<typeof staffGetSchema.parse>>({
    call: { verb: "get" },
    input,
    run: async (parsed) => {
      const model = requireStaffModel(parsed.model);
      const where = staffId({ id: parsed.id, model });

      const select = staffSelect({ fields: parsed.fields, model });

      const [record] = await staffTransaction((client) =>
        readStaffRows({ client, limit: 1, model, select, where }),
      );

      if (record === undefined) {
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
      const select = staffSelect({ fields: parsed.fields, model });

      const records = await staffTransaction((client) =>
        readStaffRows({
          client,
          limit: parsed.limit + 1,
          model,
          offset: parsed.offset,
          orderBy,
          select,
          where,
        }),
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

      const sum = staffSum({ model, sum: parsed.sum });

      const totals = await staffTransaction((client) =>
        countStaffRows({ client, model, sum, where }),
      );

      return {
        data: { count: totals.count, ...(sum ? { sum: serializeStaffValue(totals.sum) } : {}) },
        rows: totals.count,
      };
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

      const by = staffGroupBy({ by: parsed.by, model });
      const sum = staffSum({ model, sum: parsed.sum });

      const groups = await staffTransaction((client) =>
        groupStaffRows({
          by,
          client,
          limit: parsed.limit + 1,
          model,
          offset: parsed.offset,
          sum,
          where,
        }),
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
