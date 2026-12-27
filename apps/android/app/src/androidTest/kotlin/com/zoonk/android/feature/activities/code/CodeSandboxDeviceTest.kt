package com.zoonk.android.feature.activities.code

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.JsonPrimitive
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import kotlin.time.Duration
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import com.zoonk.api.models.PlayableLibraryStepActivityContentSqlPlaygroundFieldsExpectedRowsInnerInner as Cell
import com.zoonk.api.models.PlayableLibraryStepActivityContentSqlPlaygroundFieldsTablesInnerColumnsInner as Column

// Python needs the network the first time, to load Pyodide from jsDelivr.
@RunWith(AndroidJUnit4::class)
class CodeSandboxDeviceTest {
    private val scope = MainScope()
    private val sandbox = CodeSandbox(InstrumentationRegistry.getInstrumentation().targetContext, scope)

    @After
    fun stop() {
        scope.cancel()
    }

    private fun <T> onMain(
        timeout: Duration = 30.seconds,
        block: suspend CodeSandbox.() -> T,
    ): T = runBlocking { withTimeout(timeout) { withContext(Dispatchers.Main) { sandbox.block() } } }

    @Test
    fun runsJavaScriptLikeMainAndStopsALoopThatNeverEnds() {
        val printed = onMain { runProgram("console.log([1, 2], { a: 1 })\nconsole.error('careful')", SandboxLanguage.JavaScript) }
        assertEquals(
            ProgramRun(error = null, errorOutput = "careful\n", output = "[ 1, 2 ] { a: 1 }\n", stop = ProgramStop.Done, readLines = 0),
            printed,
        )

        val failed = onMain { runProgram("const a = 1\nthrow new Error('boom')", SandboxLanguage.JavaScript) }
        assertEquals(ProgramError(2, "Error: boom"), failed.error)

        val started = System.nanoTime()
        val looping = onMain { runProgram("while (true) {}", SandboxLanguage.JavaScript) }
        assertEquals(ProgramStop.Timeout, looping.stop)
        assertTrue((System.nanoTime() - started) / 1_000_000 in 3_000L..6_000L)

        assertEquals("ok\n", onMain { runProgram("console.log('ok')", SandboxLanguage.JavaScript) }.output)
    }

    @Test
    fun learnerCodeReachesNoOtherHost() {
        val code =
            """
            for (const url of ["https://unpkg.com/lodash-es@4.17.21/lodash.js", "https://cdn.jsdelivr.net/npm/lodash-es@4.17.21/lodash.js"]) {
              try {
                await import(url)
                console.log("reached")
              } catch {
                console.log("blocked")
              }
            }
            console.log(typeof fetch, typeof XMLHttpRequest, typeof WebSocket)
            """.trimIndent()

        assertEquals("blocked\nblocked\nundefined undefined undefined\n", onMain { runProgram(code, SandboxLanguage.JavaScript) }.output)
    }

    @Test
    fun aRunWhoseResultCantReachTheAppIsUnavailable() {
        val cyclic = "const message = {}\nmessage.self = message\npost({ id: state.id, line: null, message, type: 'error' })"
        assertEquals(ProgramRun.Unavailable, onMain { runProgram(cyclic, SandboxLanguage.JavaScript) })

        // Core caps a program's output and each cell far below the page's reply limit, but not a query's 200 rows of them.
        val fullRows = "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 200) SELECT hex(zeroblob(5000)) FROM n"
        assertTrue(onMain(1.minutes) { warmUp(SandboxLanguage.Sql) })
        assertEquals(QueryRun.Unavailable, onMain { runQuery(fullRows, emptyList()) })

        assertEquals("ok\n", onMain { runProgram("console.log('ok')", SandboxLanguage.JavaScript) }.output)
    }

    @Test
    fun runsPythonThroughPyodide() {
        assertTrue(onMain(2.minutes) { warmUp(SandboxLanguage.Python) })
        assertEquals("6\n", onMain { runProgram("print(sum(range(4)))", SandboxLanguage.Python) }.output)

        val failed = onMain { runProgram("x = 1\nprint(y)", SandboxLanguage.Python) }
        assertEquals(ProgramError(2, "NameError: name 'y' is not defined"), failed.error)
    }

    @Test
    fun feedsTheInputLinesToPromptAndPythonsStdin() {
        val javaScript = onMain { runProgram("console.log(prompt(), prompt(), prompt())", SandboxLanguage.JavaScript, listOf("tea", "3")) }
        assertEquals("tea 3 null\n", javaScript.output)

        assertTrue(onMain(2.minutes) { warmUp(SandboxLanguage.Python) })
        val python = onMain { runProgram("name = input(\"Name: \")\nprint(\"Hi\", name)", SandboxLanguage.Python, listOf("Ana")) }
        assertEquals("Name: Ana\nHi Ana\n", python.output)
        // The next run starts from its own lines, so none are left from the one before.
        val ended = onMain { runProgram("input()", SandboxLanguage.Python) }
        assertTrue(
            ended.error
                ?.message
                .orEmpty()
                .startsWith("EOFError"),
        )
    }

    @Test
    fun runsSqlOnAFreshDatabase() {
        val tables =
            listOf(
                SqlTable(
                    columns = listOf(Column("name", Column.Type.TEXT), Column("population", Column.Type.INTEGER)),
                    name = "countries",
                    rows =
                        listOf(
                            listOf(Cell.StringValue("Brazil"), Cell.DoubleValue(203.0)),
                            listOf(Cell.StringValue("Chile"), Cell.DoubleValue(19.0)),
                        ),
                ),
            )
        assertTrue(onMain(1.minutes) { warmUp(SandboxLanguage.Sql) })

        assertEquals(
            QueryRun.Done(QueryResult(listOf("name", "population"), listOf(listOf(JsonPrimitive("Brazil"), JsonPrimitive(203))))),
            onMain { runQuery("DELETE FROM countries WHERE population < 100; SELECT * FROM countries", tables) },
        )
        assertEquals(
            QueryRun.Done(QueryResult(listOf("count(*)"), listOf(listOf(JsonPrimitive(2))))),
            onMain { runQuery("SELECT count(*) FROM countries", tables) },
        )
        assertEquals(QueryRun.Error("no such table: country"), onMain { runQuery("SELECT * FROM country", tables) })
    }

    @Test
    fun testsRegexesWithJavaScriptsEngine() {
        assertEquals(
            RegexTest.Tested(
                shouldMatch =
                    listOf(
                        SampleResult(SampleMatch(0, 5), passes = true, sample = "12345"),
                        SampleResult(null, passes = false, sample = "9021"),
                    ),
                shouldNotMatch = listOf(SampleResult(null, passes = true, sample = "1234a")),
            ),
            onMain { testRegex("^\\d{5}$", listOf("12345", "9021"), listOf("1234a")) },
        )
        assertEquals(
            RegexTest.Tested(listOf(SampleResult(SampleMatch(1, 2), passes = true, sample = "a\u00E9")), emptyList()),
            onMain { testRegex("\\p{L}(?<=\u00E9)", listOf("a\u00E9"), emptyList()) },
        )
        assertEquals(RegexTest.Unfinished, onMain { testRegex("[", listOf("a"), listOf("b")) })
        assertEquals(RegexTest.Unsafe, onMain { testRegex("(a+)+", listOf("a"), listOf("b")) })
        assertEquals(RegexTest.Empty, onMain { testRegex("", listOf("a"), listOf("b")) })

        val started = System.nanoTime()
        assertEquals(RegexTest.Unsafe, onMain { testRegex("a*".repeat(20) + "b", listOf("a".repeat(40)), emptyList()) })
        assertTrue((System.nanoTime() - started) / 1_000_000 in 1_000L..3_000L)
        assertEquals(RegexTest.Empty, onMain { testRegex("", listOf("a"), emptyList()) })
        assertEquals("ok\n", onMain(5.seconds) { runProgram("console.log('ok')", SandboxLanguage.JavaScript) }.output)
    }
}
