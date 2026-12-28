# People's pages

Rules for someone's own page and for whoever reads it, in `packages/core/src/people`. The one promise behind all of them: nothing about anyone is ever public that they didn't choose.

- **Reading somebody else:** `getPublicPerson` and the reads beside it in `public/` are the only way any page or operation shows another person. They hold what its owner shows, and answer the same for a private page, a hidden row, a closed account and a name nobody has. A list of people for a signed-in reader leaves out whoever blocked whom (`withoutHidden`).
- **Writing one's own:** every write goes through `changeOwnPage`, under the person's lock, and returns the words it would put in front of others. On a public page they pass a check before the write counts; words that changed meanwhile are checked again. Hiding, removing and unpublishing never wait for a check.
- **Taking something back:** a write that changes what others see calls `owePageNotice` in its transaction and `expirePage` after it. The other apps are told until each answers.
- **Age:** a public page is for adults. `profiles.adultOn` is the only thing kept, never the year or the month someone answered with, and the first answer stands: only staff clear a mistyped one, in Admin or with `staff repair-birth-year`, and never on a published page. Never log the request.
- **Pictures** come only through `savePagePicture`, which turns them upright, drops the camera's data and checks them. A picture another account sent, such as Google's, is never shown to others.
- **A CV and its words are never kept,** not even in a workflow step's result, so one step takes it from the file to the page. What it brings to a public page is added hidden.
- **A company** never learns of a job someone hid or has on a private page. A logo links a job or school to its page. Only the company's team confirms a job title, and its no takes the link off and leaves the person's words. Once a company claims its page, its People list requires proof from a work email or its team.
- **Staff** take a page down with a reason its owner reads, and its pictures are deleted. Only staff put it back.
