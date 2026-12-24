import { callCenter } from "./call-center";
import { clinic } from "./clinic";
import { office } from "./office";
import { shop } from "./shop";
import { warehouse } from "./warehouse";

/** One for each kind of work, in the order the page lists them. */
export const READY_PATHS = [shop, callCenter, office, warehouse, clinic] as const;
