import { type OwnCapability, type TeamsCapability } from "./access/define-teams-capability";
import { changeRole } from "./people/change-role";
import { listGroups, makeGroup, renameGroup } from "./people/groups";
import { listPeople } from "./people/list-people";
import { seeMyPlace } from "./people/see-my-place";
import { seeMyWork } from "./work/see-my-work";

/**
 * Everything somebody can see or change for a company. Its AI, its files and the tests that catch a leak run over
 * it. One without a case in `_test-utils/capability-cases.ts` fails there.
 */
export const TEAMS_CAPABILITIES: readonly TeamsCapability[] = [
  changeRole,
  listGroups,
  listPeople,
  makeGroup,
  renameGroup,
];

/** Everything somebody can see or do of their own at a company. */
export const OWN_CAPABILITIES: readonly OwnCapability[] = [seeMyPlace, seeMyWork];
