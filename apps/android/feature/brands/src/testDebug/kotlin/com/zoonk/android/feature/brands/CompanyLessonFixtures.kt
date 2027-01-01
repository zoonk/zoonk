package com.zoonk.android.feature.brands

import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.toLessonStep
import com.zoonk.api.ApiJson
import com.zoonk.api.models.BrandCourseProduct
import com.zoonk.api.models.CompanyCourse
import com.zoonk.api.models.CompanyCourseChapter
import com.zoonk.api.models.CompanyCourseLesson
import com.zoonk.api.models.LessonCover
import com.zoonk.api.models.NextCompanyLesson
import com.zoonk.api.models.PlayableLibraryStep
import kotlinx.serialization.json.JsonPrimitive
import java.util.UUID

/** An invented company's course, with each kind of screen a lesson of it can have, as the API sends them. */
internal object CompanyLessonFixtures {
    private val chapters =
        listOf(
            "Your first invoice" to listOf("Send one from the terminal", "Give each customer a due date", "Send ten at once"),
            "When someone pays" to listOf("Hear about each payment", "Check that the message is real"),
            "Late invoices" to listOf("Remind only who’s late", "Put it on your server and let it run every morning"),
        )

    val course =
        CompanyCourse(
            chapters =
                chapters.map { (title, lessons) ->
                    CompanyCourseChapter(id(title), lessons.map { CompanyCourseLesson(id(it), it, it) }, title)
                },
            cover = LessonCover(icon = "M4 6L20 6L20 18L4 18ZM4 10L20 10", picture = null),
            id = id("course"),
            kind = CompanyCourse.Kind.HOW_TO,
            language = "en",
            line = "A small program that sends every invoice, reminds late customers and tells you who paid.",
            needs = "You need Node.js and a free Marlowick account.",
            product = BrandCourseProduct(id("Marlowick"), "Marlowick", "marlowick"),
            slug = "send-invoices",
            title = "Send invoices from your own code",
            topicId = null,
        )

    val alone =
        course.copy(
            chapters = listOf(CompanyCourseChapter(id("alone"), listOf(CompanyCourseLesson(id("day"), "day", "day")), "day")),
            id = id("single"),
            line = null,
            title = "The best day for a reminder",
        )

    private const val FILE = """import { Marlowick } from "marlowick";

const client = new Marlowick({ key: process.env.MARLOWICK_KEY });

export async function sendInvoice(customer: string, amount: number) {
  const invoice = await client.invoices.create({ customer, amount, currency: "eur", dueInDays: 14 });

  if (invoice.status !== "ready") {
    throw new Error(`Not sent: ${'$'}{invoice.problem}`);
  }

  await client.invoices.send(invoice.id, { remindDaysBefore: [3, 1], language: "customer" });
}"""

    private val LONG_FILE =
        (1..16).joinToString("\n") { "const customer$it = await client.customers.find(\"customer-$it@studio.example\");" } + "\n\n" + FILE +
            "\n\nawait sendInvoice(customer1.id, 480);"

    private const val RUN = "```bash\nnpx tsx src/send-invoice.ts --customer ana@studio.example --amount 480\n```"
    private const val FIXES =
        "| It says | Do this |\n| --- | --- |\n| `No key found` | Run `npx marlowick login` again in this folder |\n" +
            "| `Unknown customer` | Add them first |"

    private val screens =
        listOf(
            "terminal" to said("One command sends a customer their invoice.\n\n$RUN\n\n```text\nInvoice 2026-014\nStatus   sent\n```"),
            "part" to
                said(
                    "Stop before sending one that isn’t ready.\n\n```ts title=\"src/send-invoice.ts\" {1-3}\n" +
                        "  if (invoice.status !== \"ready\") {\n    throw new Error(invoice.problem);\n  }\n\n  return invoice;\n```\n\n" +
                        "A draft has no number yet, so nobody could pay it.",
                    LINK,
                ),
            "file" to said("The whole file, with what’s new marked.\n\n```ts title=\"src/send-invoice.ts\" {8-10,12}\n$FILE\n```"),
            "paste" to
                said(
                    "Give your AI this.\n\n```\nWrite a script that sends an invoice with Marlowick, and stop when one isn’t ready. " +
                        "Ask me for anything you don’t know.\n```",
                ),
            "table" to said("It may say something else.\n\n$FIXES"),
            "press" to placed("press", "New key", "Settings", "Keys for developers"),
            "turn-on" to placed("turnOn", "Remind customers 3 days before", "Reminders", link = LINK),
            "choose" to placed("choose", "Everyone in my studio", "Settings", "Who can see it"),
            "type" to placed("type", "Your website", "Settings", "Payments", value = "https://studio.example/paid"),
            "open-page" to placed("open", "Invoices", "Home"),
            "open-address" to placed("open", "marlowick.example/keys"),
            "open-file" to placed("open", ".env.local"),
            "keys" to placed("keys", "Ctrl+Shift+P"),
            "open-web" to placed("open", "http://localhost:3000/invoices", "Your browser"),
            "open-web-long" to
                placed("open", "https://marlowick.example/settings/developers/keys?project=studio-website-production&tab=new", link = LINK),
            "words" to said("You’ll have a program that sends every invoice and tells you who **paid**."),
            "words-link" to said("Make an account with `marlowick.example`. It’s free until your tenth invoice.", LINK),
            "folded" to
                said(
                    "Say what to do when one isn’t ready.\n\n```ts title=\"src/send-invoices.ts\" {25-27}\n$LONG_FILE\n```\n\n" +
                        "`throw` stops the run, so nobody gets half an invoice.",
                ),
            "ways" to WAYS,
            "sort" to SORT,
            "last" to said("Run it. The number is what your customer sees.\n\n$RUN\n\n$FIXES"),
        )

    val names = screens.map { it.first }

    private val steps: List<LessonStep> =
        screens.mapIndexed { index, (_, screen) ->
            ApiJson
                .decodeFromString(
                    PlayableLibraryStep.serializer(),
                    """{"id":"${id("step $index")}","position":$index,"imagePending":false,$screen}""",
                ).toLessonStep(index)
        }

    val groups = mapOf("a" to "wait", "b" to "wait", "c" to "wait", "d" to "call")

    fun lesson(hasNext: Boolean) =
        PageLesson(
            id = id(chapters.first().second.first()),
            title = "Send one from the terminal",
            language = "en",
            company = BrandMark("Marlowick", color = "#1f6f5c"),
            companySlug = "marlowick",
            course = course,
            steps = steps,
            endAction = ApiJson.decodeFromString(LINK),
            next = NextCompanyLesson("send-invoices", "due", "Give each customer a due date").takeIf { hasNext },
        )

    fun id(name: String): UUID = UUID.nameUUIDFromBytes(name.toByteArray())

    private fun said(
        text: String,
        action: String? = null,
    ) = """"kind":"explanation","content":{"text":${JsonPrimitive(text)}${action?.let { ""","action":$it""" }.orEmpty()}}"""

    private fun placed(
        kind: String,
        label: String,
        vararg path: String,
        value: String? = null,
        link: String? = null,
    ): String {
        val names = path.joinToString(",") { "\"$it\"" }
        val place = """{"kind":"$kind","label":"$label","path":[$names]${value?.let { ""","value":"$it"""" }.orEmpty()}}"""
        val action = link?.let { ""","action":$it""" }.orEmpty()
        return """"kind":"explanation","content":{"text":"This is where it is, **once** for each project.","place":$place$action}"""
    }
}

private const val WAYS =
    """"kind":"explanation","content":{"text":"Three ways to ask for your money","compare":{"others":[
    {"name":"A phone call","goodFor":"You hear what’s going on","stopsAt":"It’s awkward every time"}],
    "ours":{"name":"Marlowick","goodFor":"Writes to them before it’s late","stopsAt":"Can’t settle a disagreement"}}}"""

private const val LINK = """{"label":"Get your key","url":"https://marlowick.example/keys"}"""

private val SORT =
    """"kind":"activity","offersSolution":false,"content":{"template":"categorize","prompt":"What does each late invoice need?",
    "check":{"kind":"interaction","explanation":"The third late one is a habit."},"fields":{
    "groups":[{"id":"wait","label":"Wait","rule":"Wait"},{"id":"call","label":"Call","rule":"Call"}],
    "items":[{"id":"a","groupId":"wait","text":"One day late","why":"Banks rest on Sundays."},
    {"id":"b","groupId":"wait","text":"Two days late","why":"They only forgot."},
    {"id":"c","groupId":"call","text":"Late three times","why":"A note didn’t work."},
    {"id":"d","groupId":"call","text":"The bill is wrong","why":"No note settles it."}]}}"""
