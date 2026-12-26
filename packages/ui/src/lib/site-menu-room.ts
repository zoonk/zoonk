/**
 * The header's words sit closer once they need the room, and fold into the menu once they still
 * don't fit: how long they are depends on the language, so no width of the screen says it. Runs
 * inline too, serialized with `toString`, so it may use only its argument and globals.
 */
export function fitSiteMenu(header: HTMLElement) {
  const row = header.querySelector(".st-top-row");
  const end = row?.lastElementChild;

  if (!row || !end) {
    return;
  }

  for (const room of ["wide", "tight", "folded"]) {
    header.dataset.menu = room;

    if (end.getBoundingClientRect().right <= row.getBoundingClientRect().right + 1) {
      return;
    }
  }
}

export const SITE_MENU_ROOM_SCRIPT = `(${fitSiteMenu.toString()})(document.currentScript.parentElement)`;
