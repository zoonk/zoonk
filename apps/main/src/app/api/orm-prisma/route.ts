// @ts-nocheck
import { timed } from "../../../orm-bench/page";
export const GET = (request) => timed(async () => (await import("../../../orm-bench/prisma8")).reads, request);
