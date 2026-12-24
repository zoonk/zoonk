import { configure } from "arktype/config";

/**
 * Prisma checks its input with arktype, which compiles every schema when it loads: about 100 ms of
 * each cold start. Interpreting them instead only works when this runs before Prisma's modules.
 */
configure({ jitless: true });
