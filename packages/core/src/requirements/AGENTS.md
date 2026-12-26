# What the law asks

One file in `cards/<country>/` holds everything we know about one law or rule on training. The course, its dates, its proof, its certificate and its public page all read it, so a fact is fixed once.

- Open the official page and read it before writing or changing a line, and set `readOn` to that day. A law firm's summary, a search result and a model's memory are leads, never a source.
- Check the authority's own index for the current version first: a superseded PDF keeps answering at its old address.
- The words are ours and short. Never copy a law's sentence. Say what's asked, in words a new employee knows, in the place's languages and in English.
- Never say or hint that a course makes a company meet the law.
- Leave out what the text doesn't settle, and tell whoever asked for the card which sentence leaves it open. An empty list means the text says nothing, and its `words` say so.
- A line is `lesson` only when a screen may teach it. What needs somebody in the room is `person`, with who may do it.
- What the company does itself (`by: "company"`) also has a `todo`: the same as one short thing to tick ("Hang the city's poster"), since whoever runs training sees only that until they open it. `everyMonths` is for what the text wants again, so a tick counts only that long. Set `keptAs` only when what we keep is that very thing, and leave it out when the line asks for more, such as a poster beside the policy. A line kept as one of the card's `needs` isn't listed twice.
- **One card for each subject in one place.** `findLawHere` picks a company's course by the card's `subject` and where the company is, so a course picked before its place was known is picked again. A subject another place's law calls something else joins `NEAR_SUBJECTS`. The test walks every subject and place, and fails when two cards answer for one.
- A need is `wantedFirst` only when the text wants it before the training or handed out with it, with the article that says so. The company adds any other when it has it, and gives the course without it.
- When a real law doesn't fit, change the format and every card in the same change.
- Texts that several cards of a country share live in its `texts.ts`.
- `pnpm --filter @zoonk/core requirements:links` opens every official address. Run it after adding or changing one, and open by hand those that ask for a browser.
- A card for the whole European Union says what the Union's text asks. Where a country asks for more, that's a line, a date or an `orderedFor` with the country in `for`, from the country's own text.
- EUR-Lex refuses scripts. Read an act at `https://publications.europa.eu/resource/celex/<CELEX number>`, and link EUR-Lex's consolidated version when the act has been amended.
- **A law we have no course for still has a card,** or a company that trusts our list is fined for what we left out. Write it with `describeLaw`: no `lessons`, and each line still says whether a screen could teach it (`lesson`) or only somebody there (`person`). Every screen marks it, the company records who took it elsewhere, and we keep its dates. Before adding a place, look for every training its law orders for ordinary companies, not only for the ones we want to write.
- `basis: "maybe"` is for a law we couldn't open or settle. `who` says what's open and who to ask. It's listed under "Maybe", never as asked and never left out, and once we read it, it becomes a law or goes.
- [coverage.ts](coverage.ts) says how far a place's list goes. A country of the Union joins it only once its own laws on training were read, beside the Union's.
- A need the text wants first has a `template` when its authority publishes one, `without` with what the text says of having none, and `mayStayOnPaper` when people only have to be able to get to it: then the company says where it is instead of pasting it.
- [company-laws.ts](company-laws.ts) decides a company's list from its place, size and kinds of work, and what to ask it next. A new company fact or kind of work needs its question's words in the app, which won't compile without them.
- **When a law changes,** its page waits in Admin's Law changes, which a weekly reading fills. Read the page, change the card and its `readOn`, and add a line to its `changes`: what's new and from which day, in the card's languages. Its `words` are the day and the thing as a title, `means` says it in one sentence that stands alone, naming whatever it speaks of, and `weDo` only what our code does with nobody pressing anything. Companies see it by its day. Set `inLessons` only once our lessons say it too, since that's what tells people who took the old ones.
