---
name: zoonk-video
description: Use when asked for a Zoonk launch, product, feature or promo film with music, a new cut or language of one, or a numbers card, or to update one.
---

# Zoonk films

A Zoonk film is a fast 3D cartoon that makes someone think "this app is so cool, I want to use it". The cast plays inside giant versions of the app's real lesson tools, in the store screenshots' colors, and every landing sits on the beat. It is never a tour of screens: a phone in the middle of a pale frame with a narrator over it is what this replaced.

- **A film:** follow [making a film](references/films.md). The current one, `scripts/marketing/film/`, is the 2.0 launch film and the template for the next.
- **A numbers card:** one measured result as a before-and-after chart. Follow [numbers cards](references/numbers-cards.md).

Post images, carousels and short silent clips come from the [social pictures](../zoonk-social-post/references/pictures.md).

## Rules for both

- **Two languages.** US English for global channels and Brazilian Portuguese for Brazil, each with its own words, goals, exam and sample screens, in `en-US/` and `pt-BR/`.
- **True to the product.** Screens are captured from the app's components with sample data, and every claim holds in the code (`packages/core`, the catalogs), whatever the blog or older copy says. The toys may exaggerate how a lesson feels, never what the app does.
- **Nothing rendered is committed.** Work in a folder outside the repo. The scenes, words and cues are what the repo keeps.
- **Deliver** where the user asked. The default is `~/Documents/<film>/{en-US,pt-BR}/`. Move an earlier version into a `vN (…)` folder there rather than deleting it.
- **A bug you find while filming** goes to its own thread and stays out of the shot.
