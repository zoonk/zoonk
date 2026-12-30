---
name: zoonk-video
description: Use when asked for a Zoonk launch, product, feature or promo film with music, a new cut or language of one, a new film style, or a chart or code card for an engineering post, or to update one.
---

# Zoonk films

A Zoonk film makes a grown-up think "this app is so cool, I want to use it". It is fast, funny or striking, and never a tour of screens with a narrator, nor a cartoon: mascots, squeaky voices, shiny toys and confetti read as a children's app.

## Start with the style

**Before writing a film, ask the user which of these styles to use,** unless they already named one. Show every board with its name and line, then your pick for this film and why, and build in the one they choose.

| Style                                                        | What it is, and when it fits                                                                                                                                                             | Board                                    |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| [Cutouts](styles/cutouts/style.md)                           | Old photos and real app screens cut out of paper, with dry jokes and loud colors. The funniest, for launches and features.                                                               | [board](styles/cutouts/board.jpg)        |
| [I want to](styles/i-want-to/style.md)                       | Only type. "I want to" stays on screen and each goal acts out what it says, until the words turn out to be inside the app. The fastest and shortest, for a teaser or a new-goal feature. | [board](styles/i-want-to/board.jpg)      |
| [Full circle](styles/full-circle/style.md)                   | One circle stays in the center while the world changes around it, from coffee to the app. Warm and beautiful, for a brand film.                                                          | [board](styles/full-circle/board.jpg)    |
| [One thing leads to another](styles/chain-reaction/style.md) | A chain reaction in one unbroken shot, where every step is a subject. Hypnotic and the most work, for a big moment.                                                                      | [board](styles/chain-reaction/board.jpg) |
| [Start anywhere](styles/start-anywhere/style.md)             | One shy question is a dot in a sky of everything you could learn, with a path to where you want to go. The one that makes people stop and stare, not a comedy.                           | [board](styles/start-anywhere/board.jpg) |

A new cut, language or fix of an existing film keeps its style, so there's nothing to ask. For a new look, follow [adding a style](references/styles.md).

## Then

- **A film:** follow [making a film](references/films.md).
- **A card for an engineering post:** one measured result as a before-and-after chart, or a few lines of code. It has its own look, so skip the question and follow [cards](references/numbers-cards.md).

Post images, carousels and short silent clips come from the [social pictures](../zoonk-social-post/references/pictures.md).

## Rules for every film

- **Two languages.** US English for global channels and Brazilian Portuguese for Brazil, each with its own words, goals, exam and sample screens, in `en-US/` and `pt-BR/`.
- **True to the product.** Screens are captured from the app's components with sample data, and every claim holds in the code (`packages/core`, the catalogs), whatever the blog or older copy says.
- **Real pictures.** Photos are shot, licensed or in the public domain, with their source written down. Generated ones only stand in on a board: audiences punish a brand film that looks made by AI.
- **Nothing rendered is committed.** Work in a folder outside the repo. The scenes, words, cues and cutouts are what the repo keeps.
- **Deliver** where the user asked. The default is `~/Documents/<film>/{en-US,pt-BR}/`. Move an earlier version into a `vN (…)` folder there rather than deleting it.
- **A bug you find while filming** goes to its own thread and stays out of the shot.
