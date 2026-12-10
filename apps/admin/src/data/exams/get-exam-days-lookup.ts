import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { getExamDaysLookupForAdmin } from "@zoonk/core/library/exams/exam-days-lookup-view";

export const getExamDaysLookup = cacheAdminData(getExamDaysLookupForAdmin);
