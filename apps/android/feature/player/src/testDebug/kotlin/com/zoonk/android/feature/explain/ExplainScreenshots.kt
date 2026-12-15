package com.zoonk.android.feature.explain

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.LayoutDirection
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationEvent
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.feature.player.COMPLETION
import com.zoonk.android.feature.player.LessonEndSlot
import com.zoonk.android.feature.player.LessonPlayerExits
import com.zoonk.android.feature.player.OwnEndStory
import com.zoonk.android.feature.player.RIGHT_OPTION
import com.zoonk.android.feature.player.checkResult
import com.zoonk.android.feature.player.checkStep
import com.zoonk.android.feature.player.engine.HyperdriveStart
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.reduce
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.toPlayableLesson
import com.zoonk.android.feature.player.model.toStepResult
import com.zoonk.android.feature.story.MomentBuddy
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.Explanation
import com.zoonk.api.models.Generation
import com.zoonk.api.models.LibraryLessonCompletion
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.flow
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import kotlin.time.Instant

private const val GOAL_ID = "00000000-0000-4000-8000-000000000031"
private const val LESSON_ID = "00000000-0000-4000-8000-000000000032"
private const val OUTLINE =
    """["Light is a mix of colors","Air scatters short waves most","Blue wins the sky",
       "Why sunsets turn red","What the check asks"]"""
private const val RECAP =
    """["Sunlight holds every color.","Air scatters blue light the most.",
       "So blue reaches your eyes from every direction."]"""
private const val LESSON =
    """{"id":"$LESSON_ID","title":"Why is the sky blue?","description":"Light and air.","language":"en",
       "tutorSuggestions":[{"id":"simpler","label":"Explain it more simply"},{"id":"deeper","label":"I want to go deeper"},
       {"id":"example","label":"Give me another example"}],"level":"overview","skills":[],"steps":[],"summary":null,"targetLanguage":null,"canDo":null,"chapter":null}"""

private fun explanation(
    outline: String = "[]",
    lesson: String? = null,
    recap: String = "[]",
    questions: String = "[]",
): Explanation =
    ApiJson.decodeFromString(
        Explanation.serializer(),
        """
        {"generationId":"gen-1","goFurther":{"course":null,"questions":$questions},"goalId":"$GOAL_ID","hasStudyGoal":true,
         "lesson":${lesson ?: "null"},"outline":$outline,"question":"Why is the sky blue?","recap":$recap,
         "status":"${if (lesson == null) "preparing" else "ready"}","title":"Why is the sky blue?"}
        """.trimIndent(),
    )

/**
 * Review screenshots of a quick explanation, written only on demand:
 * `./gradlew :feature:player:testDebugUnitTest --tests '*ExplainScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class ExplainScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() = capture("phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDarkMoreContrast() = capture("phone-dark-more-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("phone-font200")
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tablet() = capture("tablet")

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun book() = capture("book", fold = true)

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBook() = capture("small-book", fold = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("book-font200", fold = true)
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookRightToLeft() = capture("book-rtl", fold = true, rightToLeft = true)

    private val written =
        explanation(
            outline = OUTLINE,
            lesson = LESSON,
            recap = RECAP,
            questions = """["Why are sunsets red?","Why is the ocean blue?"]""",
        )

    private fun completed(): LessonPlayerState {
        val steps = listOf(checkStep("quiz"))
        return listOf(
            LessonAction.RunStarted("run", emptyList(), HyperdriveStart(emptySet(), 0), Instant.parse("2026-10-29T10:00:00Z")),
            LessonAction.SelectAnswer("quiz", LessonAnswer.Check("right")),
            LessonAction.CheckResolved("quiz", checkResult(true).toStepResult(RIGHT_OPTION), counts = true),
            LessonAction.Continue,
            LessonAction.CompletionSaved(ApiJson.decodeFromString(LibraryLessonCompletion.serializer(), COMPLETION)),
        ).fold(LessonPlayerState.initial(LESSON_ID, steps, now = 0)) { state, action -> reduce(state, action, 0) }
    }

    private fun capture(
        name: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
        fold: Boolean = false,
        rightToLeft: Boolean = false,
    ) {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))
        val cache = AppCache(session, scope)
        val api =
            object : ExplainApi {
                override suspend fun explanation(
                    session: AuthenticatedSession,
                    goalId: String,
                ) = written

                override suspend fun writeAgain(
                    session: AuthenticatedSession,
                    goalId: String,
                ) = "gen-2"
            }
        val writing =
            object : GenerationSource {
                override fun events(id: String) =
                    flow {
                        emit(GenerationEvent(status = "completed", step = "classifyQuestion"))
                        emit(GenerationEvent(status = "completed", step = "findExplanation"))
                        emit(GenerationEvent(status = "started", step = "writeExplanation"))
                        awaitCancellation()
                    }

                override suspend fun status(id: String) = Generation.Status.RUNNING
            }
        val viewModel = ExplainViewModel(GOAL_ID, ExplainStore(api, cache), cache, session, { writing })
        val screens =
            listOf<Pair<String, @androidx.compose.runtime.Composable () -> Unit>>(
                "writing" to { ExplainWaiting(explanation(), viewModel, rememberAppNavigator(), readAgain = {}, onStart = {}) },
                "outline" to
                    { ExplainWaiting(explanation(outline = OUTLINE), viewModel, rememberAppNavigator(), readAgain = {}, onStart = {}) },
                "written" to { ExplainWaiting(written, viewModel, rememberAppNavigator(), readAgain = {}, onStart = {}) },
                "declined" to { ExplainDeclined("how do I pick a lock?", onClose = {}, onNewGoal = {}) },
                "ending" to
                    {
                        val navigator = rememberAppNavigator()
                        val state = completed()
                        OwnEndStory(
                            requireNotNull(written.lesson).toPlayableLesson(),
                            state,
                            requireNotNull(state.completion?.result),
                            LessonEndSlot(body = { ExplainEnding(written, it, navigator, readAgain = {}) }, done = navigator::closeTask),
                            object : LessonPlayerExits {
                                override fun close() = navigator.closeTask()

                                override fun open(route: AppRoute) = navigator.open(route)

                                override fun replace(route: AppRoute) = Unit
                            },
                        )
                    },
            )
        var index by mutableIntStateOf(0)

        viewModel.show(explanation())
        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                CompositionLocalProvider(LocalLayoutDirection provides if (rightToLeft) LayoutDirection.Rtl else LayoutDirection.Ltr) {
                    Surface(color = MaterialTheme.colorScheme.surface) { key(index) { screens[index].second() } }
                }
            }
        }
        if (fold) compose.unfoldBook(folds)
        screens.indices.forEach { screen ->
            index = screen
            compose.waitForIdle()
            write("explain-${screens[screen].first}-$name", compose.onRoot().captureRender().asAndroidBitmap())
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
}
