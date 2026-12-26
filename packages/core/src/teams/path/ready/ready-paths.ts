import { callCenter } from "./call-center";
import { clinic } from "./clinic";
import { office } from "./office";
import { shop } from "./shop";
import { warehouse } from "./warehouse";

export const READY_PATHS = [shop, callCenter, office, warehouse, clinic] as const;
