package com.zoonk.android.feature.practice

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.LayoutDirection
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.practice.block.BlockFinished
import com.zoonk.android.feature.practice.block.Runner
import com.zoonk.android.feature.session.blockId
import com.zoonk.android.feature.session.fixture
import com.zoonk.android.feature.session.studyBlocks
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appLocale
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.StudyBlock.Kind.LEARN
import com.zoonk.api.models.StudyBlock.Kind.PRACTICE
import com.zoonk.api.models.StudyBlock.Kind.REVIEW
import com.zoonk.api.models.StudyBlock.Status.COMPLETED
import com.zoonk.api.models.StudyBlock.Status.PENDING
import com.zoonk.api.models.StudyBlockCompletion
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Review screenshots of the question block runner, written only on demand:
 * `./gradlew :feature:practice:testDebugUnitTest --tests '*QuestionBlockScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class QuestionBlockScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    private val noGuessing =
        JsonObject(
            mapOf(
                "kind" to JsonPrimitive("noGuessing"),
                "lesson" to kotlinx.serialization.json.JsonNull,
            ),
        )

    private fun show(
        name: String,
        dark: Boolean = false,
        check: Boolean = false,
        open: Boolean = false,
        signedIn: Boolean = false,
        vararg questions: JsonObject,
    ) {
        val app = if (signedIn) signedInApp(rule.activity) else AppContainer.preview(rule.activity)
        val cache =
            AppCache(
                FakeSession(AuthenticatedSession(ANA, "token", "local")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            )
        val viewModel =
            practiceViewModel(cache, blockDetail(questions.toList())) {
                studyFeedback(isCorrect = false, explanation = "Mars is the fourth planet; the Moon orbits Earth.", streak = 0)
            }
        val read = viewModel.started()

        rule.setContent {
            ZoonkTheme(darkTheme = dark) {
                val navigator = rememberAppNavigator()
                val run by viewModel.state.collectAsStateWithLifecycle()
                run?.let { Runner(read, it, viewModel, app, navigator, onClose = {}) }
            }
        }

        if (open) rule.unfoldBook(folds)
        if (check) {
            rule.onNodeWithText("Moon", substring = true).tapForRender()
            rule.onNodeWithText(appString(R.string.practice_check)).tapForRender()
            rule.waitForIdle()
        }
        write(name)
    }

    private fun planet(vararg fields: Pair<String, Any?>) =
        blockQuestion(
            "3b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b",
            "question" to "Which of these is a planet?",
            "options" to strings("Mars", "Moon"),
            *fields,
        )

    private val next =
        blockQuestion(
            "4b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b",
            "question" to "Which is a star?",
            "options" to strings("Sun", "Venus"),
        )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() {
        show("phone-answering", questions = arrayOf(planet(), next))
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneChecked() {
        show("phone-checked", check = true, questions = arrayOf(planet(), next))
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDrillDark() {
        show(
            "phone-drill-dark",
            dark = true,
            questions =
                arrayOf(
                    planet(
                        "drill" to noGuessing,
                        "mistakeId" to "7b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b",
                    ),
                    next,
                ),
        )
    }

    private val reteach =
        JsonObject(
            mapOf(
                "kind" to JsonPrimitive("reteach"),
                "lesson" to
                    JsonObject(
                        mapOf(
                            "id" to JsonPrimitive("cb4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"),
                            "ideas" to strings("A planet orbits a star and has cleared its path.", "Moons orbit planets, not stars."),
                            "title" to JsonPrimitive("What makes a planet"),
                        ),
                    ),
            ),
        )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneIdeas() {
        show(
            "block-phone-ideas",
            signedIn = true,
            questions = arrayOf(planet("drill" to reteach, "mistakeId" to "7b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"), next),
        )
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneLargeFont() {
        RuntimeEnvironment.setFontScale(2f)
        show("phone-font200-checked", check = true, questions = arrayOf(planet(), next))
    }

    private val typed =
        blockQuestion(
            "5b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b",
            "format" to "typed",
            "question" to "What's the chemical symbol for sodium?",
            "options" to null,
        )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneTyped() {
        show("phone-typed", questions = arrayOf(typed, next))
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneTypedLargeFont() {
        RuntimeEnvironment.setFontScale(2f)
        show("phone-font200-typed", questions = arrayOf(typed, next))
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xxhdpi")
    fun bookSpread() {
        show("book-passage", open = true, questions = arrayOf(planet("set" to PASSAGE), next))
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xxhdpi")
    fun bookSpreadChecked() {
        show("book-checked", check = true, open = true, questions = arrayOf(planet(), next))
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xxhdpi")
    fun bookSpreadStatement() {
        show("book-statement", open = true, questions = arrayOf(statement, next))
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phonePassage() {
        show("phone-passage", questions = arrayOf(planet("set" to PASSAGE), next))
    }

    private val statement =
        blockQuestion(
            "5b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b",
            "format" to "trueFalse",
            "question" to "Mars is the fourth planet from the Sun.",
            "options" to null,
        )

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletPassageBeside() {
        show("tablet-passage", questions = arrayOf(planet("set" to PASSAGE), next))
    }

    private val missions =
        JsonArray(
            listOf("practice" to "done", "review" to "todo").map { (kind, status) ->
                JsonObject(
                    mapOf(
                        "done" to JsonPrimitive(if (status == "done") 1 else 0),
                        "kind" to JsonPrimitive(kind),
                        "status" to JsonPrimitive(status),
                        "total" to JsonPrimitive(1),
                    ),
                )
            },
        )

    private fun showDone(
        name: String,
        fold: Boolean = false,
        dark: Boolean = false,
        mapReview: Boolean = false,
        direction: LayoutDirection = LayoutDirection.Ltr,
        day: Array<Pair<String, Any?>> = emptyArray(),
    ) {
        val completion: StudyBlockCompletion =
            com.zoonk.android.feature.session.decodeFixture(
                "study-block-completion",
                "story" to timedStory(mapReview),
                "missions" to missions,
                "completedMissions" to JsonArray(listOf(JsonPrimitive("practice"))),
                "reached" to
                    JsonObject(
                        mapOf(
                            "energy" to JsonPrimitive(64),
                            "level" to
                                JsonObject(
                                    mapOf(
                                        "brainPower" to JsonPrimitive(3501),
                                        "color" to JsonPrimitive("yellow"),
                                        "level" to JsonPrimitive(3),
                                    ),
                                ),
                        ),
                    ),
                "blocks" to studyBlocks(PRACTICE to COMPLETED, LEARN to PENDING, REVIEW to PENDING),
                "blockId" to blockId(0).toString(),
                "brainPower" to if (mapReview) 0 else 50,
                "correct" to if (mapReview) 0 else 2,
                "nextBlockId" to blockId(1).toString(),
                "total" to if (mapReview) 0 else 3,
                *day,
            )
        val cache =
            AppCache(
                FakeSession(AuthenticatedSession(ANA, "token", "local")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            )
        val viewModel = practiceViewModel(cache, blockDetail(emptyList()))
        rule.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = dark) {
                CompositionLocalProvider(LocalLayoutDirection provides direction) {
                    BlockFinished(
                        completion,
                        review = mapReview,
                        viewModel,
                        onClose = {},
                    )
                }
            }
        }
        rule.mainClock.advanceTimeBy(10_000)
        if (fold) rule.unfoldBook(folds)
        rule.onNodeWithText(formatMinutes(if (mapReview) 3 else 1, appLocale())).assertExists()
        write(name)
    }

    private fun timedStory(mapReview: Boolean): JsonObject {
        val id = blockId(0)
        val opening =
            if (mapReview) {
                """{"kind":"done","id":"done:$id","taskKind":"review","brainPower":0,"correct":0,"total":0,"netScore":null,"seconds":150}"""
            } else {
                """{"kind":"done","id":"done:$id","taskKind":"practice","brainPower":50,"correct":2,"total":3,"netScore":null,"seconds":40},
                   {"kind":"level","id":"level:$id","color":"yellow","level":3,"brainPower":3501},
                   {"kind":"energy","id":"energy:$id","reached":64},
                   {"kind":"missions","id":"missions:$id","offered":$missions,"completed":["practice"],"bonus":{"amount":20,"paid":true}}"""
            }
        return ApiJson.parseToJsonElement("""{"version":1,"completionId":"$id","beats":[$opening]}""").jsonObject
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneDone() = showDone("phone-block-done")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun mapReviewDone() =
        showDone(
            "map-review-done",
            mapReview = true,
            day =
                arrayOf(
                    "blocks" to studyBlocks(REVIEW to COMPLETED, LEARN to PENDING, LEARN to PENDING, LEARN to PENDING),
                    "missions" to JsonArray(emptyList()),
                    "completedMissions" to JsonArray(emptyList()),
                    "fullMeal" to JsonObject(mapOf("bonus" to JsonPrimitive(0), "paid" to JsonPrimitive(false))),
                    "reached" to fixture("study-block-completion")["reached"],
                    "dayProgress" to
                        JsonObject(
                            mapOf(
                                "catchUp" to kotlinx.serialization.json.JsonNull,
                                "lead" to JsonPrimitive("done"),
                                "lessonsComing" to JsonPrimitive(false),
                                "percent" to JsonPrimitive(25),
                            ),
                        ),
                    "sessionBar" to JsonObject(mapOf("completed" to JsonPrimitive(1), "total" to JsonPrimitive(4))),
                ),
        )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneDonePastMidpointCatchingUp() =
        showDone(
            "block-past-midpoint-catchup-some",
            day =
                arrayOf(
                    "sessionBar" to JsonObject(mapOf("completed" to JsonPrimitive(5), "total" to JsonPrimitive(8))),
                    "blocks" to studyBlocks(*Array(8) { (if (it % 3 == 2) REVIEW else LEARN) to if (it < 5) COMPLETED else PENDING }),
                    "blockId" to blockId(4).toString(),
                    "nextBlockId" to blockId(5).toString(),
                    "dayProgress" to
                        JsonObject(
                            mapOf(
                                "catchUp" to JsonObject(mapOf("doneToday" to JsonPrimitive(2), "lessonsLeft" to JsonPrimitive(22))),
                                "lead" to JsonPrimitive("left"),
                                "lessonsComing" to JsonPrimitive(false),
                                "percent" to JsonPrimitive(62),
                            ),
                        ),
                ),
        )

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookDone() = showDone("book-block-done", fold = true)

    @Test
    @Config(qualifiers = "w841dp-h701dp-xhdpi")
    fun stageBook() = showDone("stage-book", fold = true)

    @Test
    @Config(qualifiers = "w841dp-h701dp-xhdpi", fontScale = 2f)
    fun stageBookAtTwiceTheFontSize() = showDone("stage-book-font200", fold = true)

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBookDone() = showDone("small-book-block-done", fold = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-night-xhdpi")
    fun bookDoneDarkMoreContrast() = showDone("book-block-done-dark-more-contrast", fold = true, dark = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookDoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        showDone("book-block-done-font200", fold = true)
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookDoneRightToLeft() = showDone("book-block-done-rtl", fold = true, direction = LayoutDirection.Rtl)

    @Test
    @Config(qualifiers = "w700dp-h840dp-xhdpi")
    fun mediumDone() = showDone("medium-block-done")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletDone() = showDone("tablet-block-done")

    private fun write(name: String) {
        val bitmap = rule.onRoot().captureRender(scenario = name).asAndroidBitmap()
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
    }
}
