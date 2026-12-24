import { reportFailure } from "@zoonk/utils/logger";
import { prisma } from "../index";
import { writeSeedCompany, writeSeedLibrary } from "./seed/index";

writeSeedLibrary(prisma)
  .then((now) => writeSeedCompany(prisma, { now }))
  .then(async () => {
    await prisma.close();
    process.exit(0);
  })
  .catch(async (error: unknown) => {
    reportFailure("Seeding the local Library failed", { error });
    await prisma.close();
    process.exit(1);
  });
