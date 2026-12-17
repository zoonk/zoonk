package com.zoonk.android.feature.mock.chooser

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.material3.Surface
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performSemanticsAction
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.exam.FakeMockApi
import com.zoonk.android.feature.exam.GOAL
import com.zoonk.android.feature.exam.mockOptions
import com.zoonk.android.feature.exam.writingPaperApi
import com.zoonk.android.feature.mock.MockStore
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/** Review screenshots of the mock chooser, written only with `-Pzoonk.shots=<folder>`. No goldens. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class MockChooserScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun phone() = capture("chooser-phone")

    @Test
    @Config(qualifiers = "pt-rBR-w411dp-h1400dp-xxhdpi")
    fun phoneInPortuguese() = capture("chooser-phone-pt")

    @Test
    @Config(qualifiers = "w411dp-h1400dp-night-xxhdpi")
    fun phoneDarkMoreContrast() = capture("chooser-phone-dark-more-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h2800dp-xhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("chooser-phone-font200")
    }

    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun phonePreparing() = capturePreparing("chooser-phone-preparing")

    @Test
    @Config(qualifiers = "w411dp-h1400dp-night-xxhdpi")
    fun phonePreparingDark() = capturePreparing("chooser-phone-preparing-dark", dark = true)

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun tabletPreparing() = capturePreparing("chooser-tablet-preparing")

    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun phonePreparingAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capturePreparing("chooser-phone-preparing-font200")
    }

    @Test
    @Config(qualifiers = "pt-rBR-w411dp-h1400dp-xxhdpi")
    fun phonePreparingInPortuguese() = capturePreparing("chooser-phone-preparing-pt", day = "Dia 1", start = "Começar")

    /** Nothing is writing the paper: the note says to come back. */
    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun phonePreparingWithNothingWriting() = capturePreparing("chooser-phone-preparing-come-back", writing = false)

    private val clock = Clock.fixed(Instant.now(), ZoneId.systemDefault())

    private fun capturePreparing(
        name: String,
        dark: Boolean = false,
        writing: Boolean = true,
        day: String = appString(R.string.mock_chooser_day, 1),
        start: String = appString(R.string.mock_chooser_start),
    ) {
        starts.starts = listOf { preparing() }
        val mocks =
            if (writing) {
                writingPaperApi(mockOptions(OPTIONS), clock.millis())
            } else {
                FakeMockApi(mockOptions(OPTIONS))
            }
        // A tap leaves its ripple drawn in Robolectric's later frames, which a device never shows; the semantics action picks without one.
        capture(name, dark = dark, mocks = mocks) {
            compose.onNodeWithText(day).tapForRender()
            compose.onNodeWithText(start).tapForRender()
        }
    }

    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun phoneReady() =
        capture(
            "chooser-phone-ready",
            options = """$OPTIONS,"requested":{"shape":{"area":null,"day":1,"kind":"full"},"status":"ready"}""",
        ) {
            compose.onNodeWithText(appString(R.string.mock_chooser_day, 1)).tapForRender()
        }

    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun phoneWithoutPlus() = capture("chooser-phone-free", options = """$OPTIONS,"access":"plusRequired"""")

    /** A free learner's Start shows the gate in the bar's note, over Subscribe. */
    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun phoneGate() = capture("chooser-phone-gate", options = """$OPTIONS,"access":"plusRequired"""") { startLocked() }

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun expandedGate() = capture("chooser-expanded-gate", options = """$OPTIONS,"access":"plusRequired"""") { startLocked() }

    @Test
    @Config(qualifiers = "w700dp-h1400dp-xhdpi")
    fun medium() = capture("chooser-medium")

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun book() = capture("chooser-book", fold = true)

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBook() = capture("chooser-small-book", fold = true)

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun expanded() = capture("chooser-expanded")

    /** A mock of questions only: its usual time shows under the limit. */
    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun expandedQuestionsOnly() =
        capture("chooser-expanded-day-2") {
            compose.onNodeWithText(appString(R.string.mock_chooser_day, 2)).tapForRender()
        }

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-night-xhdpi")
    fun expandedDark() = capture("chooser-expanded-dark", dark = true)

    /** A picked mock with a result: its tile ringed, its size over Start. */
    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun phonePicked() = capture("chooser-phone-picked") { pick("Mathematics") }

    @Test
    @Config(qualifiers = "w390dp-h844dp-xxhdpi")
    fun phoneTwoTests() = capture("chooser-phone-two-tests", options = TWO_TESTS)

    @Test
    @Config(qualifiers = "w390dp-h1400dp-xxhdpi")
    fun phoneTwoTestsPicked() = capture("chooser-phone-two-tests-picked", options = TWO_TESTS) { pick("Public ethics") }

    @Test
    @Config(qualifiers = "w390dp-h1400dp-night-xxhdpi")
    fun phoneTwoTestsPickedDark() =
        capture("chooser-phone-two-tests-picked-dark", dark = true, options = TWO_TESTS) { pick("Public ethics") }

    @Test
    @Config(qualifiers = "pt-rBR-w390dp-h1400dp-xxhdpi")
    fun phoneTwoTestsPickedInPortuguese() = capture("chooser-phone-two-tests-picked-pt", options = TWO_TESTS) { pick("Public ethics") }

    @Test
    @Config(qualifiers = "w390dp-h2800dp-xhdpi")
    fun phoneTwoTestsAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("chooser-phone-two-tests-font200", options = TWO_TESTS) { pick("Public ethics") }
    }

    @Test
    @Config(qualifiers = "w700dp-h1400dp-xhdpi")
    fun mediumTwoTests() = capture("chooser-medium-two-tests", options = TWO_TESTS) { pick("Public ethics") }

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun expandedTwoTestsPicked() = capture("chooser-expanded-two-tests-picked", options = TWO_TESTS) { pick("Public ethics") }

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-night-xhdpi")
    fun expandedTwoTestsPickedDark() =
        capture("chooser-expanded-two-tests-picked-dark", dark = true, options = TWO_TESTS) { pick("Public ethics") }

    @Test
    @Config(qualifiers = "w390dp-h844dp-xxhdpi")
    fun phoneTwoTestsWaitingForAChoice() =
        capture("chooser-phone-two-tests-needs-choice", options = TWO_TESTS_NEEDS_CHOICE) {
            pickWrittenTest()
            compose.onNodeWithText(appString(R.string.essay_choose_groups, "Specialty")).assertIsDisplayed()
        }

    @Test
    @Config(qualifiers = "w390dp-h844dp-xxhdpi")
    fun phoneWrittenTestPreparing() {
        starts.starts = listOf { preparing() }
        capture("chooser-phone-written-preparing", mocks = writingPaperApi(mockOptions(TWO_TESTS), clock.millis())) {
            pickWrittenTest()
            compose.onNodeWithText(appString(R.string.mock_chooser_start)).tapForRender()
            compose.onNodeWithText(appString(R.string.mock_preparing_keep_studying)).assertIsDisplayed()
        }
    }

    @Test
    @Config(qualifiers = "w390dp-h844dp-xxhdpi")
    fun phoneWrittenTestRefusedForToday() {
        starts.starts =
            listOf {
                throw ApiException(
                    ApiError.Unavailable,
                    "USAGE_LIMIT_REACHED",
                    status = 429,
                    details = ApiJson.parseToJsonElement("""{"returnsOn":"${LocalDate.now().plusDays(1)}"}"""),
                )
            }
        capture("chooser-phone-written-refused", options = TWO_TESTS) {
            pickWrittenTest()
            compose.onNodeWithText(appString(R.string.mock_chooser_start)).tapForRender()
            compose.onNodeWithText(appString(R.string.mock_chooser_start)).assertIsNotEnabled()
        }
    }

    private fun pickWrittenTest() = pick("Written test")

    private fun pick(name: String) = compose.onNodeWithText(name).tapForRender()

    private fun startLocked() {
        compose.onNodeWithText(appString(R.string.mock_chooser_day, 1)).tapForRender()
        compose.onNodeWithText(appString(R.string.mock_chooser_start)).tapForRender()
    }

    private val starts = FakeMockStartApi()

    private fun capture(
        name: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
        options: String = OPTIONS,
        fold: Boolean = false,
        mocks: FakeMockApi = FakeMockApi(mockOptions(options)),
        act: () -> Unit = {},
    ) {
        compose.setContent {
            val context = LocalContext.current
            val app = remember { AppContainer.preview(context) }
            val cache =
                remember {
                    AppCache(
                        FakeSession(AuthenticatedSession("ana", "token", "local")),
                        CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
                    )
                }
            val store = remember { MockStore(mocks, cache) }
            CompositionLocalProvider(LocalClock provides clock) {
                ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                    Surface {
                        MockChooser(
                            goalId = GOAL,
                            app = app,
                            navigator = rememberAppNavigator(),
                            mockStore = store,
                            starter = remember { MockStarter(starts, cache, store) },
                        )
                    }
                }
            }
        }
        if (fold) compose.unfoldBook(folds)
        compose.waitForIdle()
        act()
        compose.waitForIdle()
        write(
            name,
            compose
                .onAllNodes(isRoot())
                .onLast()
                .captureRender()
                .asAndroidBitmap(),
        )
    }

    private fun write(
        name: String,
        bitmap: Bitmap,
    ) {
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
    }

    private companion object {
        val TWO_TESTS =
            """
            "areaColors":{"Public administration":"business"},
            "examName":"CGU",
            "options":[
             {"area":null,"areas":["Public administration"],"covers":null,"day":null,"estimatedMinutes":300,"kind":"objective","lastPercent":56,
              "leftOut":[],"minutes":300,"objectiveOnly":true,"questions":170,"written":[],
              "sections":[{"kind":"objective","minutes":300,"name":"Objective tests (P1, P2 and P3)","questions":170,"session":"Morning"}]},
             {"area":null,"areas":[],"covers":null,"day":null,"estimatedMinutes":210,"kind":"written","leftOut":[],"minutes":210,
              "objectiveOnly":false,"questions":0,"written":["Written test"],"pacing":"official",
              "sections":[{"kind":"written","minutes":210,"name":"Written test","questions":2,"session":"Afternoon",
                "tasks":[{"count":1,"description":"An essay"},{"count":1,"description":"A summary"}]}]},
             {"area":null,"areas":["Public administration"],"covers":null,"day":null,"estimatedMinutes":510,"kind":"full","leftOut":[],
              "minutes":510,"objectiveOnly":false,"questions":170,"written":["Written test"],
              "sections":[{"kind":"objective","minutes":300,"name":"Objective test","questions":170,"session":"Morning"},
               {"kind":"written","minutes":210,"name":"Written test","questions":2,"session":"Afternoon",
                "tasks":[{"count":1,"description":"An essay"},{"count":1,"description":"A summary"}]}]},
             {"area":null,"areas":["Public administration"],"covers":null,"day":null,"estimatedMinutes":150,"kind":"half",
              "leftOut":[{"name":"Written test","part":"writtenInFull"}],"minutes":150,"objectiveOnly":true,"questions":85,"written":[],
              "sections":[{"kind":"objective","minutes":150,"name":"Objective test","questions":85,"session":"Morning"}]},
             ${subject("Political science", 70)},${subject("Brazilian society", 50)},${subject("Public ethics", 40)},
             ${subject("Public administration")},${subject("Governance and risk", 75)},${subject("Transparency and ombudsman")},
             ${subject("Public law", 88)},${subject("Evidence and AI")},${subject("Government auditing", 63)}],
            "lastMock":{"blockId":"6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a03","correct":4,"examQuestions":170,"finishedAt":"2026-12-15T15:00:00Z",
             "measure":4,"number":2,"purpose":"practice","scoring":"raw","shape":{"area":"Public ethics","day":null,"kind":"area"},"total":10}
            """.trimIndent()

        fun subject(
            name: String,
            lastPercent: Int? = null,
        ) = """{"area":"$name","areas":["$name"],"covers":null,"day":null,"estimatedMinutes":16,"kind":"area",""" +
            lastPercent?.let { """"lastPercent":$it,""" }.orEmpty() +
            """"leftOut":[],"minutes":18,"objectiveOnly":true,"questions":10,"written":[]}"""

        private const val NEEDS_CHOICE = """"availability":{"status":"needsChoice","choiceGroups":["Specialty"]},"""

        val TWO_TESTS_NEEDS_CHOICE =
            TWO_TESTS
                .replace(""""pacing":"official",""", """"pacing":"official",$NEEDS_CHOICE""")
                .replace(""""kind":"full","leftOut":[],""", """"kind":"full","leftOut":[],$NEEDS_CHOICE""")

        val OPTIONS =
            """
            "areaColors":{"Human Sciences":"history","Languages":"languages","Mathematics":"math","Natural Sciences":"health"},
            "examName":"ENEM",
            "options":[{"area":null,"day":1,"kind":"full","areas":["Languages","Human Sciences"],"covers":null,"estimatedMinutes":330,"lastPercent":62,
              "leftOut":[],"minutes":330,"objectiveOnly":false,"questions":90,"written":["Essay"]},
             {"area":null,"day":1,"kind":"half","areas":["Languages"],"covers":null,"estimatedMinutes":140,"leftOut":[],
              "minutes":165,"objectiveOnly":true,"questions":45,"written":[]},
             {"area":null,"day":2,"kind":"full","areas":["Mathematics","Natural Sciences"],"covers":null,"estimatedMinutes":280,"leftOut":[],
              "minutes":300,"objectiveOnly":false,"questions":90,"written":[]},
             {"area":"Mathematics","day":null,"kind":"area","areas":["Mathematics"],"covers":null,"estimatedMinutes":120,"lastPercent":48,
              "leftOut":[{"name":null,"part":"numeric"}],"minutes":135,"objectiveOnly":false,"questions":45,"written":[]},
             {"area":"Languages","day":null,"kind":"area","areas":["Languages"],"covers":null,"estimatedMinutes":110,"lastPercent":100,"leftOut":[],
              "minutes":135,"objectiveOnly":false,"questions":45,"written":[]}],
            "lastMock":{"blockId":"6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a03","correct":52,"examQuestions":180,"finishedAt":"2026-10-20T15:00:00Z",
             "measure":52,"number":2,"purpose":"practice","scoring":"raw","shape":{"area":null,"day":1,"kind":"full"},"total":90},
            "sizeSource":{"formats":null,"material":false,"pastEdition":{"edition":"2024 exam","title":null,"url":"https://www.inep.gov.br/enem"},
             "questions":"notice","subjects":"pastEdition","time":"unstated"}
            """.trimIndent()
    }
}
