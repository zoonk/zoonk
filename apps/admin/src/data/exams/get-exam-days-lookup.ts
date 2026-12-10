import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { getExamDaysLookupForAdmin } from "@zoonk/core/library/exams/record-exam-days";

export const getExamDaysLookup = cacheAdminData(getExamDaysLookupForAdmin);
