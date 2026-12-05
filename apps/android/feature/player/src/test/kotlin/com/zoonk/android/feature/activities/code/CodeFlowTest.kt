package com.zoonk.android.feature.activities.code

import androidx.activity.ComponentActivity
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isEnabled
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.pressKey
import androidx.compose.ui.test.requestFocus
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.player.LessonPlayerHarness
import com.zoonk.android.feature.player.checkResult
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.ui.components.LayoutPart
import com.zoonk.android.ui.components.LayoutPartKey
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.LessonStepAnswer
import kotlinx.coroutines.CompletableDeferred
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith

/** Main's computing activity tests, played in the real player against a scripted sandbox. */
@OptIn(ExperimentalTestApi::class)
@RunWith(AndroidJUnit4::class)
class CodeFlowTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private val harness = LessonPlayerHarness(rule) { folder.newFolder() }
    private val graded = mutableListOf<ActivityAnswer?>()
    private lateinit var scripted: ScriptedSandbox

    private fun play(
        step: LessonStep,
        expected: ActivityExpected?,
        isCorrect: Boolean,
        answer: (JsonObject) -> JsonElement,
    ) {
        harness.codeSandbox = { scope -> ScriptedSandbox(scope, answer).also { scripted = it }.sandbox }
        harness.play(listOf(step)) {
            grade = { _, input ->
                graded += (input.answer as? LessonStepAnswer.LessonStepAnswerActivityValue)?.value?.answer
                checkResult(isCorrect, expected = expected)
            }
        }
    }

    private fun playFixture(
        fixture: String,
        isCorrect: Boolean,
        answer: (JsonObject) -> JsonElement,
    ) = play(ActivityFixtures.step(fixture), ActivityFixtures.expected(fixture), isCorrect, answer)

    private fun tap(text: String) = rule.onNodeWithText(text).performScrollTo().performClick()

    private fun shows(text: String) = rule.waitUntilAtLeastOneExists(hasText(text, substring = true), WAIT_MS)

    private fun waitForCheckEnabled() =
        rule.waitUntil(WAIT_MS) {
            runCatching { rule.onNodeWithText(appString(R.string.player_action_check)).assertIsEnabled() }.isSuccess
        }

    private fun line(number: Int): SemanticsNodeInteraction =
        rule.onNode(hasContentDescription(appString(R.string.activities_code_line_yours, number)))

    /** As main's `SandboxRunBar`: Run stays outlined beside Check, and a task's run says Run again only while exploring. */
    @Test
    fun anAnsweringRunQuestionKeepsRunOutlinedAndCheckAsItsOneFilledAction() {
        playFixture("codeRunner", isCorrect = true) { ScriptedSandbox.printed("5050\n") }
        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsNotEnabled()
        val filled =
            rule.onAllNodes(
                SemanticsMatcher("filled action") {
                    it.config.getOrNull(LayoutPartKey)?.variant == LayoutPart.Variant.Filled
                } and isEnabled(),
            )
        filled.assertCountEquals(0)
        tap(appString(R.string.activities_code_run))
        waitForCheckEnabled()
        filled.assertCountEquals(1)
        filled[0].assert(hasText(appString(R.string.player_action_check)))
        line(2).performTextReplacement("for n in range(1, 101):")
        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsNotEnabled()
        filled.assertCountEquals(0)
        rule.onNodeWithText(appString(R.string.activities_code_run)).assertIsEnabled()
        rule.onNodeWithText(appString(R.string.activities_code_run_again)).assertDoesNotExist()
    }

    @Test
    fun aRunsOutputComesBackAfterAndroidClosesTheAppInTheBackground() {
        val restoration = StateRestorationTester(rule)
        harness.codeSandbox = { scope -> ScriptedSandbox(scope) { ScriptedSandbox.printed("5050\n") }.sandbox }
        harness.play(listOf(ActivityFixtures.step("codeRunner")), restoration = restoration)

        line(2).performTextReplacement("for n in range(1, 101):")
        tap(appString(R.string.activities_code_run))
        rule.waitUntil(WAIT_MS) { rule.onAllNodesWithText("5050").fetchSemanticsNodes().size == 2 }

        harness.viewModel = harness.openAgain()
        restoration.emulateSavedInstanceStateRestore()

        rule.onAllNodesWithText("5050").assertCountEquals(2)
        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsEnabled()
    }

    /** Folding or unfolding recreates the screen: a run stopped at the time limit still says so, and code edited since still says it changed. */
    @Test
    fun aRunsStopAndLaterEditsStayWhenTheScreenIsRecreated() {
        val restoration = StateRestorationTester(rule)
        harness.codeSandbox = { scope -> ScriptedSandbox(scope) { ApiJson.parseToJsonElement(TIMED_OUT) }.sandbox }
        harness.play(listOf(endlessRunner), restoration = restoration)

        tap(appString(R.string.activities_code_run))
        shows(STOPPED)
        restoration.emulateSavedInstanceStateRestore()
        rule.onNode(hasText(STOPPED, substring = true)).assertExists()

        line(2).performTextReplacement("while (n < 3) { n += 1; }")
        shows(CHANGED)
        restoration.emulateSavedInstanceStateRestore()
        rule.onNode(hasText(CHANGED, substring = true)).assertExists()
    }

    @Test
    fun anEndlessLoopStopsAtTheTimeLimitAndEnterRunsTheFix() {
        play(endlessRunner, javaScriptExpected, isCorrect = false) { request ->
            if ("while (true)" in request.code) {
                ApiJson.parseToJsonElement(TIMED_OUT)
            } else {
                ScriptedSandbox.printed("counted to 3\n")
            }
        }

        tap(appString(R.string.activities_code_run))
        shows(STOPPED)
        line(2).performTextReplacement("while (n < 3) { n += 1; }")
        line(2).requestFocus().performKeyInput { pressKey(Key.Enter) }

        shows("counted to 3")
        waitForCheckEnabled()
    }

    @Test
    fun editingWhileItRunsLeavesTheLateOutputStaleUntilTheNewCodeRuns() {
        play(javaScriptRunner, javaScriptExpected, isCorrect = true) { request ->
            ScriptedSandbox.printed(if ("n * 2" in request.code) "[ 2, 4, 6 ]\n" else "[ 1, 2, 3 ]\n")
        }
        val pending = CompletableDeferred<Unit>()
        scripted.gate = pending

        tap(appString(R.string.activities_code_run))
        line(2).performTextReplacement("const doubled = numbers.map((n) => n * 2);")
        pending.complete(Unit)

        shows(appString(R.string.activities_code_changed_code))
        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsNotEnabled()
        scripted.gate = null
        tap(appString(R.string.activities_code_run))

        waitForCheckEnabled()
        val runs = scripted.requests.filter { it.getValue("type").jsonPrimitive.content == "runProgram" }
        assertEquals("const doubled = numbers.map((n) => n * 2);", runs.last().code.lines()[1])
    }

    @Test
    fun eachRunRunsTheCodeAsItIsWhenRunIsTapped() {
        play(javaScriptRunner, javaScriptExpected, isCorrect = true) { request ->
            ScriptedSandbox.printed(if ("n * 2" in request.code) "[ 2, 4, 6 ]\n" else "[ 2, 3, 4 ]\n")
        }

        line(2).performTextReplacement("const doubled = numbers.map((n) => n + 1);")
        tap(appString(R.string.activities_code_run))
        shows("[ 2, 3, 4 ]")
        line(2).performTextReplacement("const doubled = numbers.map((n) => n * 2);")
        tap(appString(R.string.activities_code_run))

        val runs = { scripted.requests.filter { it.getValue("type").jsonPrimitive.content == "runProgram" } }
        rule.waitUntil(WAIT_MS) { runs().size == 2 }
        assertEquals(
            listOf("const doubled = numbers.map((n) => n + 1);", "const doubled = numbers.map((n) => n * 2);"),
            runs().map { it.code.lines()[1] },
        )
        rule.waitUntil(WAIT_MS) { rule.onAllNodesWithText("[ 2, 4, 6 ]").fetchSemanticsNodes().size == 2 }
    }

    private fun field(name: String) = rule.onNode(hasContentDescription(name))

    private fun sqlRows(request: JsonObject): JsonElement {
        val query = request.getValue("query").jsonPrimitive.content
        val rows =
            listOf(listOf("India", 1451), listOf("China", 1419), listOf("Indonesia", 283)) +
                if (" OR " in query) listOf(listOf("Brazil", 212)) else emptyList()
        val cells = rows.map { (name, people) -> listOf(JsonPrimitive(name as String), JsonPrimitive(people as Int)) }
        val result = QueryResult(listOf("name", "pop_millions"), cells)
        return sandboxJson.encodeToJsonElement<QueryRun>(QueryRun.Done(result))
    }

    /** Folding or unfolding recreates the screen: a query's last result stays, even once the query changed since. */
    @Test
    fun aQuerysResultStaysWhenTheScreenIsRecreatedAfterAnEdit() {
        val restoration = StateRestorationTester(rule)
        harness.codeSandbox = { scope -> ScriptedSandbox(scope, ::sqlRows).sandbox }
        harness.play(listOf(ActivityFixtures.step("sqlPlayground")), restoration = restoration)

        field(appString(R.string.activities_code_query)).performTextReplacement("SELECT name, pop_millions FROM countries;")
        tap(appString(R.string.activities_code_run))
        shows(appPlural(R.plurals.activities_code_your_result_rows, 3, 3))
        field(appString(R.string.activities_code_query)).performTextReplacement("SELECT name FROM countries;")
        restoration.emulateSavedInstanceStateRestore()

        rule.onNodeWithText(appPlural(R.plurals.activities_code_your_result_rows, 3, 3)).assertExists()
        rule.onNodeWithText(appString(R.string.activities_code_changed_query)).assertExists()
    }

    @Test
    fun typingDuringAPendingQueryKeepsItsLateRowsStale() {
        playFixture("sqlPlayground", isCorrect = true, ::sqlRows)
        val pending = CompletableDeferred<Unit>()

        field(appString(R.string.activities_code_query)).performTextReplacement("SELECT name FROM countries;")
        scripted.gate = pending
        tap(appString(R.string.activities_code_run))
        field(appString(R.string.activities_code_query)).performTextReplacement("SELECT name FROM countries ORDER BY name;")
        pending.complete(Unit)

        shows(appString(R.string.activities_code_changed_query))
        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsNotEnabled()
        scripted.gate = null
        tap(appString(R.string.activities_code_run))
        waitForCheckEnabled()
    }

    @Test
    fun aRerunThatEndsAfterCheckLeavesTheCheckedOutput() {
        var runs = 0
        play(javaScriptRunner, javaScriptExpected, isCorrect = false) {
            runs += 1
            ScriptedSandbox.printed(if (runs == 1) "first\n" else "second\n")
        }

        tap(appString(R.string.activities_code_run))
        shows("first")
        val pending = CompletableDeferred<Unit>()
        scripted.gate = pending
        line(2).requestFocus().performKeyInput { pressKey(Key.Enter) }
        line(2).performKeyInput {
            keyDown(Key.CtrlLeft)
            pressKey(Key.Enter)
            keyUp(Key.CtrlLeft)
        }
        shows(appString(R.string.player_verdict_incorrect))
        pending.complete(Unit)
        rule.waitForIdle()

        rule.onNodeWithText("second").assertDoesNotExist()
        assertEquals(listOf(outputAnswer("first\n")), graded)
    }

    @Test
    fun startingOverClearsTheAnswerAndTheNextCheckUsesAFreshRun() {
        play(javaScriptRunner, javaScriptExpected, isCorrect = true) { request ->
            ScriptedSandbox.printed(if ("n * 2" in request.code) "[ 2, 4, 6 ]\n" else "[ 1, 2, 3 ]\n")
        }

        tap(appString(R.string.activities_code_run))
        waitForCheckEnabled()
        tap(appString(R.string.activities_code_start_over))
        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsNotEnabled()
        rule.onNodeWithText("[ 1, 2, 3 ]").assertDoesNotExist()

        line(2).performTextReplacement("const doubled = numbers.map((n) => n * 2);")
        line(2).requestFocus().performKeyInput { pressKey(Key.Enter) }
        waitForCheckEnabled()
        harness.tap(appString(R.string.player_action_check))
        shows(appString(R.string.player_verdict_correct))
        assertEquals(listOf(outputAnswer("[ 2, 4, 6 ]\n")), graded)
    }

    @Test
    fun aHugeCellStillShowsTheResult() {
        playFixture("sqlPlayground", isCorrect = true) {
            val cell = JsonPrimitive("A".repeat(400_000))
            sandboxJson.encodeToJsonElement<QueryRun>(QueryRun.Done(QueryResult(listOf("blob"), listOf(listOf(cell)))))
        }

        field(appString(R.string.activities_code_query)).performTextReplacement("SELECT hex(zeroblob(200000)) AS blob;")
        tap(appString(R.string.activities_code_run))

        shows(appPlural(R.plurals.activities_code_your_result_rows, 1, 1))
    }

    private companion object {
        const val WAIT_MS = 5_000L
        const val TIMED_OUT = """{"error":null,"errorOutput":"","output":"","stop":"timeout"}"""
        val STOPPED get() = appPlural(R.plurals.activities_code_stopped_after, 3, 3)
        val CHANGED get() = appString(R.string.activities_code_changed_code)

        val javaScriptFields =
            """
            "editableLines":[2],"expectedOutput":"[ 2, 4, 6 ]","language":"javascript",
            "mistakes":[{"feedback":"map returns a new array.","output":"[ 1, 2, 3 ]"}],
            "solution":"const numbers = [1, 2, 3];\nconst doubled = numbers.map((n) => n * 2);\nconsole.log(doubled);"
            """

        val javaScriptRunner =
            runner(""""starterCode":"const numbers = [1, 2, 3];\nconst doubled = numbers.map((n) => n);\nconsole.log(doubled);"""")

        val endlessRunner = runner(""""starterCode":"let n = 0;\nwhile (true) { n += 1; }\nconsole.log(\"counted to \" + n);"""")

        val javaScriptExpected =
            ApiJson.decodeFromString(
                ActivityExpected.serializer(),
                """{"answer":{"kind":"output","output":"[ 2, 4, 6 ]"},"kind":"interaction"}""",
            )

        fun runner(starterCode: String) =
            ActivityFixtures.step(
                ApiJson
                    .parseToJsonElement(
                        """
                        {"check":{"explanation":"Here is why.","kind":"interaction"},"prompt":"Double every number.",
                         "template":"codeRunner","fields":{$javaScriptFields,$starterCode}}
                        """,
                    ).jsonObject,
                id = "runner",
            )
    }
}
