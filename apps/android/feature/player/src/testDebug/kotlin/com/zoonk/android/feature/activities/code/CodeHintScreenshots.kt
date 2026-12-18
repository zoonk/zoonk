package com.zoonk.android.feature.activities.code

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextReplacement
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.player.FakeLessonPlayerApi
import com.zoonk.android.feature.player.LESSON_ID
import com.zoonk.android.feature.player.LessonPlayer
import com.zoonk.android.feature.player.LessonPlayerExits
import com.zoonk.android.feature.player.LessonPlayerStore
import com.zoonk.android.feature.player.LessonPlayerViewModel
import com.zoonk.android.feature.player.TodayChoices
import com.zoonk.android.feature.player.checkResult
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.playable
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ActivityHint
import com.zoonk.api.models.ActivityHintFocus
import com.zoonk.api.models.LessonStepAnswer
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** The replay's exercise: the learner wrote the product in instead of reading it with `input()`. */
private fun productStep(id: String) =
    ActivityFixtures.step(
        ApiJson.parseToJsonElement(
            """
            {
              "check": { "explanation": "input() asks for the product and returns what you type.", "kind": "interaction" },
              "fields": {
                "editableLines": [1],
                "expectedOutput": "Product: Bottle\nBottle",
                "input": ["Bottle"],
                "language": "python",
                "mistakes": [],
                "solution": "product = input(\"Product: \")\nprint(product)",
                "starterCode": "product = \"\"\nprint(product)"
              },
              "prompt": "Change the first line so the store asks for a product and saves the answer in product.",
              "template": "codeRunner"
            }
            """.trimIndent(),
        ),
        id,
    )

private const val HARDCODED = "product = \"Bottle\""
private const val READS = "product = input(\"Product: \")"
private const val UNFINISHED = "product ="

private class HintScene(
    val name: String,
    val step: String,
    val act: CodeHintScreenshots.(ScriptedHints) -> Unit,
)

/** Hints answered in order, as the API would. */
private class ScriptedHints : ActivityHints {
    val queue = ArrayDeque<MutationResult<ActivityHint>>()

    override suspend fun hint(
        stepId: String,
        request: com.zoonk.api.models.ActivityHintRequest,
    ) = queue.removeFirstOrNull() ?: MutationResult.Failed(ApiError.Unavailable, status = 503)
}

private fun hint(
    text: String,
    kind: ActivityHintFocus.Kind? = null,
    index: Long = 1,
) = MutationResult.Done(ActivityHint(kind?.let { ActivityHintFocus(index, it) }, text))

/**
 * Review screenshots of a code exercise's hints in a lesson (stuck, a hint, the second hint, the Solution, a match, an error,
 * a hint that couldn't come, and the SQL playground's), written only on demand:
 * `./gradlew :feature:player:testDebugUnitTest --tests '*CodeHintScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class CodeHintScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val temporary = TemporaryFolder()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w390dp-h844dp-xxhdpi")
    fun phone() = capture("phone")

    @Test
    @Config(qualifiers = "w390dp-h844dp-night-xxhdpi")
    fun phoneDark() = capture("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w390dp-h1600dp-xxhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("phone-font200")
    }

    private fun type(text: String) {
        compose.onAllNodes(hasSetTextAction()).onFirst().performTextReplacement(text)
        compose.waitForIdle()
    }

    private fun tap(text: String) {
        compose.onNodeWithText(text).performScrollTo().tapForRender()
        compose.waitForIdle()
    }

    private fun run() = tap(appString(R.string.activities_code_run))

    private val scenes =
        listOf(
            HintScene("stuck", "product") {
                type(HARDCODED)
                run()
                run()
            },
            HintScene("first", "product") { hints ->
                hints.queue +=
                    hint("Your code prints Bottle itself. Which line should read the input instead?", ActivityHintFocus.Kind.INPUT)
                tap(appString(R.string.activities_code_hint))
            },
            HintScene("hint2", "product") { hints ->
                hints.queue += hint("input() can show a prompt and returns what the learner typed.", ActivityHintFocus.Kind.LINE)
                tap(appString(R.string.activities_code_hint))
            },
            HintScene("reveal", "product") { tap(appString(R.string.activities_code_solution)) },
            HintScene("match", "match") {
                type(READS)
                run()
            },
            HintScene("error", "error") {
                type(UNFINISHED)
                run()
            },
            HintScene("refused", "refused") {
                type(HARDCODED)
                run()
                tap(appString(R.string.activities_code_hint))
            },
            HintScene("sql", "sql") { hints ->
                type("SELECT name FROM countries")
                run()
                hints.queue += hint("Check which continent the third country is in.", ActivityHintFocus.Kind.OUTPUT_ROW, 3)
                tap(appString(R.string.activities_code_hint))
            },
            HintScene("sql-reveal", "sql") {
                tap(appString(R.string.activities_code_hint))
                tap(appString(R.string.activities_code_solution))
            },
        )

    private fun capture(
        size: String,
        dark: Boolean = false,
    ) {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))
        val cache = AppCache(session, scope)
        val drafts = DraftStore(temporary.newFolder(), scope)
        val hints = ScriptedHints()
        val sandbox =
            ScriptedSandbox(scope) { request ->
                if ("query" in request) {
                    val rows = listOf("India", "China", "Brazil", "Indonesia").map { listOf(JsonPrimitive(it)) }
                    sandboxJson.encodeToJsonElement<QueryRun>(QueryRun.Done(QueryResult(listOf("name"), rows)))
                } else {
                    val code = request.getValue("code").jsonPrimitive.content
                    val run =
                        when {
                            // Python's input() prints its prompt, then the program prints what it read.
                            "input(" in code -> {
                                ProgramRun(null, "", "Product: Bottle\nBottle\n", ProgramStop.Done, readLines = 1)
                            }

                            code
                                .lines()
                                .first()
                                .trimEnd()
                                .endsWith("=") -> {
                                ProgramRun(ProgramError(1, "SyntaxError: invalid syntax"), "", "", ProgramStop.Error, readLines = 0)
                            }

                            else -> {
                                ProgramRun(null, "", "Bottle\n", ProgramStop.Done, readLines = 0)
                            }
                        }
                    sandboxJson.encodeToJsonElement(run)
                }
            }.sandbox
        val runs = ScriptedCodeRuns()
        val exits =
            object : LessonPlayerExits {
                override fun close() = Unit

                override fun open(route: AppRoute) = Unit

                override fun replace(route: AppRoute) = Unit
            }
        var index by mutableIntStateOf(0)
        val stepIds = scenes.map { it.step }.distinct()

        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                CompositionLocalProvider(
                    LocalSnackbarHostState provides SnackbarHostState(),
                    LocalCodeSandbox provides sandbox,
                    LocalCodeRuns provides runs,
                    LocalExerciseHelp provides ExerciseHelp(LESSON_ID, hints),
                ) {
                    val scene = scenes[index]
                    key(scene.step) {
                        val id = "00000000-0000-4000-8000-00000000000${stepIds.indexOf(scene.step)}"
                        val step = if (scene.step == "sql") ActivityFixtures.step("sqlPlayground", id = id) else productStep(id)
                        val lesson = remember { playable(listOf(step)) }
                        val viewModel =
                            remember {
                                val api =
                                    FakeLessonPlayerApi(LessonLoad.Ready(lesson)).apply {
                                        grade = { _, input ->
                                            val answer = (input.answer as? LessonStepAnswer.LessonStepAnswerActivityValue)?.value?.answer
                                            checkResult(
                                                isCorrect = !answer.isRevealed,
                                                feedback = "input() asks for the product and returns what you type.",
                                            )
                                        }
                                    }
                                LessonPlayerViewModel(
                                    LESSON_ID,
                                    null,
                                    null,
                                    LessonPlayerStore(api, cache),
                                    cache,
                                    session,
                                    TodayChoices(drafts),
                                    drafts,
                                    saved = SavedStateHandle(),
                                    tapped = true,
                                )
                            }
                        val state by viewModel.state.collectAsState()
                        val ending by viewModel.ending.collectAsState()
                        LaunchedEffect(Unit) { viewModel.open(lesson) }
                        state?.let { LessonPlayer(lesson, it, ending, viewModel, exits, rememberAppNavigator()) }
                    }
                }
            }
        }
        scenes.forEachIndexed { at, scene ->
            index = at
            compose.waitForIdle()
            scene.act(this, hints)
            compose.mainClock.advanceTimeBy(PAST_SETTLE)
            compose.waitForIdle()
            write("${scene.name}-$size", compose.onRoot().captureRender().asAndroidBitmap())
        }
    }

    private fun write(
        name: String,
        bitmap: Bitmap,
    ) {
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
        println("Screenshot ${file.path}")
    }

    private companion object {
        const val PAST_SETTLE = 600L
    }
}
