# Signing in to a school locally

The seed's schools and people are invented. An adult's address is their first name at `@zoonk.test`, with its code in the local mailbox ([running the app locally](local-app.md)).

- **Riverbend School** (United States), with a person of every kind: `dana` (principal), `cora` (coordinator), `rita` (office), `nadia` (counselor), `fay` (money), `grace` (teaches 6A), `theo` (teaches 7B math), `june` (teaches 1A, whose math lesson is heard instead of read), `hope` (teaches 1B, whose children are learning to write), `sam` (substitute, with the lessons Grace left for him), `jill` (Ava's and Max's mother, with a question, a talk and times to meet the teacher waiting), `frank` (Ava's father, who may not see her).
- **Escola Jardim das Águas** (Brazil): `sandra` (principal), `ivo` (counselor), `marina` (teaches 6º A math), `caetano` (teaches 9º A, which took a test like Saeb, and math to the 3ª série, which sits ENEM), `celia` (Lia's mother), `nilza` (Davi's mother, whose terms are shared).
- **Serra Clara**, a small town in Brazil with six schools: `nair` (the town's office), `beto` (Escola Ipê Amarelo), `zilda` (Escola Rio Manso), `lara` (teaches its 1º A, learning to write, with a lesson that's heard), and by their family names `prado` (Escola Boa Vista), `santana` (Escola Monte Alto) and `teles` (Escola Porto Novo). It's a school day there whatever day the seed runs, and for two weeks after: a test is on, Porto Novo takes no attendance, Monte Alto hasn't given the test, and nobody signed in at Escola Linha Nova. Its classes hand work in, so Results has Use beside Learning, and Boa Vista's 6º A has a full report. At Jardim das Águas, `caetano`'s 9º A has learning paths in every state. Lara's class has a practice that's heard, half of it done, and a test open on screens. Its official list has four more schools to add, and it asked Escola Morro Azul (`morais`), whose principal didn't answer.
- **Colegio Las Acacias** (Mexico): `lucia`, `ramiro` (6.º A, and 1.º A with a lesson that's heard, for the class's wall). **Oakfield Primary** (England): `priya`, `alun`. Both are practice spaces until someone reads their country's privacy law.
- **Quarry Hill School** (United States), which pays for School alone, with none of our lessons: `ines` (principal), `wade` (teaches 6 North), `signe` (Bea's mother).
- **A teacher alone,** in a country nobody prepared, in the first week of a trial: `teresa`.
- **Harbor Rings School,** in an invented country with every odd rule at once (five terms, two sessions a day, 1 is the best mark): `mira` (principal), `osk` (teaches Ring 4 East).
- **Larkfield College** (United States), a college with no grades and no families: `maud` (principal), `reed` (counselor), `olive` (teaches Calculus 1 and an evening class). Its students log in with their own email at `/email`: `bianca`, `kenji` or `anneke` at `@zoonk.test`, with the code in the same mailbox.
- **Rede Vale Verde** (Brazil), a network with a late payment: `vidal` (money). **Maple Street School** (United States), whose plan ended: `joan` (principal). **Fern Lane School** (United States), whose trial ended two days ago: `noel` (principal). Oakfield's trial ends next week.

`marina` works in two schools and has a daughter in a third.

**A student has no account:** at Larkfield they use their email, and anywhere else open `/classes/<id>/keys` as their teacher for the class's code and everyone's pictures, then `/student` in another browser.

**A family's link** needs no account: `packages/core/scripts/write-family-message.ts` takes a message as JSON and answers with the address each adult's phone would get, as `apps/schools/e2e/family.ts` does. Omar's grandfather Tariq has no account and reads Arabic. Nothing leaves this machine: emails land in the local mailbox, and texts and WhatsApp don't exist without their accounts.

**Admin's Schools,** as `owner@zoonk.test`, has what our team would find: somebody asking to talk, a late payment, a trial about to end, a school to confirm.

**To time a school's pages,** `pnpm --filter @zoonk/db db:town` fills a database of its own with 50 schools, 20,000 students and a year behind them, and prints its address.

## A school nobody seeded

The seeded schools have hours, plans, a team and a year that began, which hides whatever a new one lacks. After a change to what a school meets in its first hour, be somebody new: type the school's name on the home page and go on, by what the screens say alone, to a lesson being written and a teacher who joined from the invitation. Do it for a school its country's list has and one it hasn't, for a teacher alone, in the holidays before the year (set the dates), and in a country whose curriculum we don't have (Portugal). `x-vercel-ip-country` on the app's own requests says where the visitor is. Official lists load with `pnpm --filter @zoonk/core schools:official`.

A preview has none of the schedules: what a press starts by itself works there, and what waits for the minute's check doesn't. Its lists of schools have to be loaded too.
