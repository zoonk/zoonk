import "server-only";
import { keepHere } from "./keep-official-list";
import { type OfficialListFiles, readOfficialList } from "./read-official-list";
import { sendOfficialList } from "./send-official-list";
import { type OfficialListName } from "./sources";

/**
 * Brings one publisher's list into this machine's database, from its own file. Loading it again updates it, and a
 * school that's no longer there leaves the list and never the schools opened from it.
 */
export function loadOfficialSchools({
  apply = true,
  files,
  name,
}: {
  apply?: boolean;
  files: OfficialListFiles;
  name: OfficialListName;
}) {
  return sendOfficialList({
    apply,
    lines: readOfficialList({ files, name }),
    send: keepHere({ apply, list: name }),
  });
}
