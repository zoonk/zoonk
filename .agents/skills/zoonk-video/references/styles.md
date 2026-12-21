# Adding a style

A style is an art direction any film can use: an idea, a look and a way of moving. It is not one film's script.

1. **Study films people love,** not only ones about learning. `film:watch` breaks down a public YouTube film from its `https://www.youtube.com/watch?v=…` link: ask how often it cuts, when the product first shows, the colors, what the words say and what the sound does.
2. **Draw six to eight frames** at 1920×1080 as a board, showing a course, an exam and a language. A style that only works for one of them makes Zoonk look like that one thing.
3. **Test it blind.** Show the board to two models with no context and ask what age it's for, how childish it looks from 0 to 10, how much they'd want to try the product and what the product is. Include an existing style's board for scale. Above 3 for childish, or a product nobody can name, means it isn't ready.
4. **Get the user's yes** on the board before building a film with it.
5. **Save it** as `styles/<name>/` and add its row to the table in [the skill](../SKILL.md), which is what the user chooses from. `pnpm agent-rules:check` fails while the row is missing.
   - `board.jpg`: the frames on one sheet, 1600 px wide.
   - `style.md`: the idea, the look, how it moves and sounds, how it covers Zoonk, what to watch out for and how it's made, under the headings the others use.

Code a style needs, such as the paper kit, goes in `scripts/marketing/film/<name>/` once a film uses it, so the second film in that style starts from it.

After a film ships, bring what it taught back into its `style.md` and replace the board with real frames.

## What makes films feel fast and grown-up

- Few words and no narrator. A word needs only a quarter of a second to land, a joke needs a second to be got.
- The product shows within six seconds, large, cropped to the part that matters.
- Cuts every half to two and a half seconds, with one hard stop just before the biggest moment.
- Two or three strong colors, real materials, strict type.
- Playful comes from dry jokes and adult stakes (rent, a career, an exam), never from cuteness.
- The app must belong to the film's world. A beautiful film that cuts to a plain screen drops there, and viewers say so.
