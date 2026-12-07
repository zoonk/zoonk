package com.zoonk.android.feature.today

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.layout.FoldingFeature
import androidx.window.testing.layout.FoldingFeature
import androidx.window.testing.layout.TestWindowLayoutInfo
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.WithTabRootBar
import com.zoonk.android.data.ANA
import com.zoonk.android.data.account
import com.zoonk.android.feature.session.decodeFixture
import com.zoonk.android.feature.session.fixture
import com.zoonk.android.feature.session.toDayView
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LanguageTodaySpeaking
import com.zoonk.api.models.MistakeListAvailability
import com.zoonk.api.models.MockOptions
import com.zoonk.api.models.Today
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.Locale

/**
 * Review screenshots of Today's day states, written only on demand:
 * `./gradlew :app:testDebugUnitTest --tests '*TodayScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class TodayScreenshots {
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
    @Config(qualifiers = "w360dp-h800dp-xxhdpi")
    fun narrowestPhone() = capture("phone-narrow")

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
    @Config(qualifiers = "w700dp-h1000dp-xhdpi")
    fun foldUnfolded() = capture("medium")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tablet() = capture("tablet")

    @Test
    @Config(qualifiers = "w1280dp-h1600dp-xhdpi")
    fun tabletAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("tablet-font200")
    }

    @Test
    @Config(qualifiers = "w700dp-h2000dp-xhdpi")
    fun mediumAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("medium-font200")
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun book() = capture("book", fold = true)

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBook() = capture("small-book", fold = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-night-xhdpi")
    fun bookDarkMoreContrast() = capture("book-dark-more-contrast", dark = true, moreContrast = true, fold = true)

    @Test
    @Config(qualifiers = "w852dp-h1766dp-xhdpi")
    fun bookAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("book-font200", fold = true)
    }

    /** The longest and a CJK translation of the extra rows' tag. */
    @Test
    @Config(qualifiers = "pl-w411dp-h891dp-xxhdpi")
    fun extrasInPolish() = captureDay("today-done-extras-pl", doneWithExtras())

    @Test
    @Config(qualifiers = "ja-w411dp-h891dp-xxhdpi")
    fun extrasInJapanese() = captureDay("today-done-extras-ja", doneWithExtras())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun examEve() = captureDay("today-exam-eve", examEveDay(mock = false), signedIn = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun mockEve() = captureDay("today-mock-eve", examEveDay(mock = true), signedIn = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun allSkipped() = captureDay("today-all-skipped", allSkippedDay(today = mapOf("weeklyChallenge" to null)))

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun allSkippedWithChallenge() = captureDay("today-all-skipped-with-challenge", allSkippedDay())

    /** A narrow goal's next lesson, with its subject and test on the line under it, and alone. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun narrowGoal() = captureDay("today-narrow-goal-phone", narrowGoalDay())

    @Test
    @Config(qualifiers = "w360dp-h800dp-xxhdpi")
    fun narrowGoalNarrowestPhone() = captureDay("today-narrow-goal-phone-narrow", narrowGoalDay())

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun narrowGoalDarkMoreContrast() =
        captureDay("today-narrow-goal-phone-dark-more-contrast", narrowGoalDay(), dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun narrowGoalAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureDay("today-narrow-goal-phone-font200", narrowGoalDay())
    }

    @Test
    @Config(qualifiers = "w700dp-h1000dp-xhdpi")
    fun narrowGoalMedium() = captureDay("today-narrow-goal-medium", narrowGoalDay())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun narrowGoalAlone() = captureDay("today-narrow-goal-alone-phone", narrowGoalDay(alone = true))

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun narrowGoalAloneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureDay("today-narrow-goal-alone-phone-font200", narrowGoalDay(alone = true))
    }

    private fun captureDay(
        name: String,
        read: TodayRead.Day,
        signedIn: Boolean = false,
        dark: Boolean = false,
        moreContrast: Boolean = false,
    ) {
        compose.setContent { ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) { Screen(read, signedIn = signedIn) } }
        compose.waitForIdle()
        write(name, compose.onRoot().captureRender(scenario = name).asAndroidBitmap())
    }

    /** Beside the day, as a phone's sheet shows it. */
    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun focusTestProposal() = captureFocusTestNotice("today-proposal-sheet-light", day = "notice-plan-change-focus-test")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-night-xhdpi")
    fun focusTestProposalDark() = captureFocusTestNotice("today-proposal-sheet-dark", dark = true, day = "notice-plan-change-focus-test")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun focusTestNotice() = captureFocusTestNotice("today-light")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun focusTestNoticeDark() = captureFocusTestNotice("today-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun missedDaysNotice() = captureFocusTestNotice("today-behind-light", day = "notice-behind")

    /** "See what changes" opens the sheet with what the missed days cost the plan; its window alone is drawn. */
    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun missedDaysNoticePanel() {
        val read = DAYS.first { it.first == "notice-behind" }.second
        compose.setContent { ZoonkTheme { Screen(read) } }
        compose.onNodeWithText(appString(R.string.today_see_changes)).tapForRender()
        compose.waitForIdle()
        write(
            "today-behind-sheet-light",
            compose
                .onAllNodes(isRoot())
                .onLast()
                .captureRender()
                .asAndroidBitmap(),
        )
    }

    /** Beside the day, the suggestion opens as a panel with what a phone's sheet shows; the sheet's dialog window isn't captured. */
    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun focusTestNoticePanel() = captureFocusTestNotice("today-sheet-light")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-night-xhdpi")
    fun focusTestNoticePanelDark() = captureFocusTestNotice("today-sheet-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun placementChangePhone() = captureFocusTestNotice("today-placement-change-phone", day = "notice-placement-change")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun placementChangePhoneDark() =
        captureFocusTestNotice("today-placement-change-phone-dark", dark = true, day = "notice-placement-change")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun placementChangeTablet() = captureFocusTestNotice("today-placement-change-tablet", day = "notice-placement-change")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-night-xhdpi")
    fun placementChangeTabletDark() =
        captureFocusTestNotice("today-placement-change-tablet-dark", dark = true, day = "notice-placement-change")

    /** An exam choice that takes several options, beside the day and in a phone's sheet. */
    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun examModulesPanel() = captureFocusTestNotice("today-exam-modules-panel", day = "notice-exam-modules")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-night-xhdpi")
    fun examModulesPanelDarkMoreContrast() =
        captureFocusTestNotice("today-exam-modules-panel-dark", dark = true, day = "notice-exam-modules")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun examModulesSheet() =
        captureNoticeSheet("today-exam-modules-sheet", day = "notice-exam-modules", open = appString(R.string.today_exam_choice_choose))

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun examModulesSheetAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureNoticeSheet(
            "today-exam-modules-sheet-font200",
            day = "notice-exam-modules",
            open = appString(R.string.today_exam_choice_choose),
        )
    }

    private fun captureNoticeSheet(
        name: String,
        day: String,
        open: String,
    ) {
        val read = DAYS.first { it.first == day }.second
        compose.setContent { ZoonkTheme { Screen(read) } }
        compose.onNodeWithText(open).tapForRender()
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

    /** The Focus test's suggestion on Today, or its proposal on [day]. */
    private fun captureFocusTestNotice(
        name: String,
        dark: Boolean = false,
        day: String = "notice-focus-test",
    ) {
        val read = DAYS.first { it.first == day }.second
        compose.setContent { ZoonkTheme(darkTheme = dark) { Screen(read) } }
        compose.waitForIdle()
        write(name, compose.onRoot().captureRender().asAndroidBitmap())
    }

    private fun capture(
        name: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
        fold: Boolean = false,
    ) {
        var index by mutableIntStateOf(0)
        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                key(index) { Screen(DAYS[index].second, signedIn = DAYS[index].first == "notice-missing-member") }
            }
        }
        DAYS.indices.forEach { day ->
            index = day
            if (fold) unfold()
            compose.waitForIdle()
            write("today-${DAYS[day].first}-$name", compose.onRoot().captureRender().asAndroidBitmap())
        }
    }

    @Composable
    private fun Screen(
        read: TodayRead.Day,
        signedIn: Boolean = false,
    ) {
        val context = LocalContext.current
        val account = if (signedIn) account(ANA) else null
        val app = remember { AppContainer.preview(context, account = account) }
        LaunchedEffect(app) {
            if (signedIn) app.sessions.restore()
        }
        val navigator = rememberAppNavigator()
        val viewModel = viewModel { TodayViewModel(app.studyOpener, app.today, app.plans, app.focusTests) }

        WithTabRootBar(app, navigator) {
            TabRootScaffold { padding ->
                TodayDay(
                    read,
                    app.today.today,
                    false,
                    viewModel,
                    navigator,
                    padding,
                    buddy =
                        com.zoonk.android.ui.characters
                            .BuddyLook(),
                    buddyName = "Zu",
                    snackbars = app.snackbars,
                    refreshIfChanged = app.today::refreshIfChanged,
                    refreshIfLessonsMoved = app.today::refreshIfLessonsMoved,
                    practice = {
                        TodayPracticeRows(
                            MistakeListAvailability(ready = 3),
                            MOCKS,
                            SPEAKING,
                            completedLessons = true,
                            savedLessons = true,
                            navigate = {},
                        )
                    },
                )
            }
        }
    }

    /** Opens the book flat, telling again what the fold composed, as a device tells every new reader. */
    private fun unfold() =
        repeat(2) {
            compose.waitForIdle()
            folds.overrideWindowLayoutInfo(
                TestWindowLayoutInfo(
                    listOf(
                        FoldingFeature(
                            compose.activity,
                            state = FoldingFeature.State.FLAT,
                            orientation = FoldingFeature.Orientation.VERTICAL,
                        ),
                    ),
                ),
            )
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
        fun examChoice(
            group: String,
            options: List<String>,
            take: Int,
        ) = buildJsonObject {
            put("group", group)
            putJsonObject("leftOut") {
                put("examPoints", null as Int?)
                put("examQuestions", null as Int?)
                put("name", group)
                put("points", null as Int?)
                put("questions", 24 * take)
            }
            put(
                "options",
                buildJsonArray {
                    options.forEach { name ->
                        add(
                            buildJsonObject {
                                put("name", name)
                                put("shortName", null as String?)
                            },
                        )
                    }
                },
            )
            put("required", false)
            put("subjects", buildJsonArray {})
            put("take", take)
        }

        val MOCKS: MockOptions by lazy {
            decodeFixture<MockOptions>(
                "mock-options",
                "access" to "plusRequired",
                "options" to JsonArray(listOf(fixture("mock-option", "kind" to "area", "area" to "Biologia"))),
            )
        }

        val SPEAKING = LanguageTodaySpeaking(access = LanguageTodaySpeaking.Access.PLUS_REQUIRED, title = "IELTS")

        val DAYS: List<Pair<String, TodayRead.Day>> by lazy {
            listOfNotNull(
                // A real read saved as `today.json` in the shots folder (GET /v1/today) renders first.
                File(System.getProperty("zoonk.shots").orEmpty(), "today.json").takeIf { it.isFile }?.let { file ->
                    val read =
                        com.zoonk.api.ApiJson
                            .decodeFromString<Today>(file.readText())
                    "real" to TodayRead.Day(read, read.session.toDayView())
                },
                "unopened" to unopened(),
                "started" to started(),
                "notice-exam" to
                    day(
                        blocks = lessons(3),
                        next = 0,
                        today =
                            mapOf(
                                "notice" to "exam",
                                "exam" to
                                    fixture(
                                        "exam-moment",
                                        "stage" to "dayBefore",
                                        "dayBefore" to "review",
                                        "examName" to "ENEM",
                                        "sessionsDone" to 41,
                                        "mocksTaken" to 3,
                                        "prepared" to true,
                                        "day" to
                                            buildJsonObject {
                                                put("date", "2026-11-08")
                                                put("label", null as String?)
                                                put("startTime", "13:30")
                                            },
                                        "checklist" to
                                            JsonArray(
                                                listOf("documents", "blackPen", "route", "sleep").map {
                                                    kotlinx.serialization.json.JsonPrimitive(it)
                                                },
                                            ),
                                        "tools" to
                                            JsonArray(listOf(kotlinx.serialization.json.JsonPrimitive("A black pen with a clear barrel"))),
                                    ),
                            ),
                    ),
                "notice-exam-choice" to
                    day(
                        blocks = lessons(3),
                        next = 0,
                        today =
                            mapOf(
                                "notice" to "examChoice",
                                "examChoice" to examChoice("Língua estrangeira", listOf("Inglês", "Espanhol"), take = 1),
                            ),
                    ),
                "notice-exam-modules" to
                    day(
                        blocks = lessons(3),
                        next = 0,
                        today =
                            mapOf(
                                "notice" to "examChoice",
                                "examChoice" to
                                    examChoice("Módulos disciplinares", listOf("Biología", "Química", "Derecho", "Premedicina"), take = 2),
                            ),
                    ),
                "notice-placement-change" to
                    day(
                        blocks = lessons(3),
                        next = 0,
                        today =
                            mapOf(
                                "notice" to "planChange",
                                "planChange" to
                                    fixture(
                                        "plan-change",
                                        "status" to "applied",
                                        "canUndo" to true,
                                        "kind" to "testedOut",
                                        "lessonsSkipped" to 6,
                                    ),
                            ),
                    ),
                "notice-plan-change-focus-test" to
                    day(
                        blocks = lessons(3),
                        next = 0,
                        today =
                            mapOf(
                                "notice" to "planChange",
                                "planChange" to
                                    fixture(
                                        "plan-change",
                                        "status" to "proposed",
                                        "canApply" to true,
                                        "source" to "focusTest",
                                        "kind" to "edited",
                                        "operations" to
                                            ApiJson.parseToJsonElement(
                                                """[{"kind":"focusAreas","areas":["Administrative law","Mathematics"]}]""",
                                            ),
                                        "effect" to
                                            ApiJson.parseToJsonElement(
                                                """
                                                {"endDateAfter":"2026-12-10","endDateBefore":"2026-12-10","lessonsAdded":0,"lessonsRemoved":2,
                                                 "areaEnds":[{"area":"Administrative law","after":"2026-11-28","before":"2026-11-27","lessonsGained":1},
                                                  {"area":"Mathematics","after":"2026-12-02","before":"2026-11-28","lessonsGained":1}]}
                                                """.trimIndent(),
                                            ),
                                    ),
                            ),
                    ),
                "notice-plan-change" to
                    day(
                        blocks = lessons(3),
                        next = 0,
                        today =
                            mapOf(
                                "notice" to "planChange",
                                "planChange" to
                                    fixture(
                                        "plan-change",
                                        "status" to "proposed",
                                        "canApply" to true,
                                        "source" to "tutor",
                                        "reason" to "Two more lessons of Biologia a week, where your answers slip most.",
                                    ),
                            ),
                    ),
                "notice-missing-member" to
                    day(
                        blocks = lessons(3),
                        next = 0,
                        today =
                            mapOf(
                                "notice" to "planChange",
                                "planChange" to
                                    fixture(
                                        "plan-change",
                                        "status" to "proposed",
                                        "canApply" to true,
                                        "source" to "memberCheck",
                                        "operations" to
                                            ApiJson.parseToJsonElement(
                                                """[{"kind":"addSkills","skills":[{"area":"Long surahs","beforeSkillId":null,"lessons":1,
                                                    "name":"Memorize An-Nahl","skillId":"00000000-0000-0000-0000-000000000001"}]}]""",
                                            ),
                                        "reason" to "Your plan covers every surah of the Quran except An-Nahl.",
                                    ),
                            ),
                    ),
                "notice-behind" to
                    day(
                        blocks = lessons(3),
                        next = 0,
                        today =
                            mapOf(
                                "notice" to "planChange",
                                "planChange" to
                                    fixture(
                                        "plan-change",
                                        "status" to "applied",
                                        "kind" to "missedDays",
                                        "effect" to
                                            ApiJson.parseToJsonElement(
                                                """
                                                {"endDateAfter":"2026-12-10","endDateBefore":"2026-12-10","lessonsAdded":0,"lessonsRemoved":0,
                                                 "topicsLeftOut":[{"area":"Biology","topics":["Ecology","Evolution"]}]}
                                                """.trimIndent(),
                                            ),
                                        "behind" to
                                            buildJsonObject {
                                                put("canFocus", true)
                                                put("coveredAfter", 0.72)
                                                put("coveredBefore", 0.8)
                                                put("currentMinutes", 30)
                                                put("measure", "exam")
                                            },
                                    ),
                            ),
                    ),
                "notice-insight" to
                    day(
                        blocks = lessons(3),
                        next = 0,
                        today =
                            mapOf(
                                "notice" to "insight",
                                "insight" to
                                    fixture(
                                        "memory-insight",
                                        "message" to "You miss the last questions of a session more often. Try a short break before them.",
                                    ),
                            ),
                    ),
                "notice-focus-test" to
                    day(
                        blocks = lessons(3),
                        next = 0,
                        today =
                            mapOf(
                                "notice" to "focusTest",
                                "focusTest" to
                                    buildJsonObject {
                                        put("minutes", 15)
                                    },
                            ),
                    ),
                "short-plan" to
                    day(
                        blocks = lessons(3),
                        next = 0,
                        today =
                            mapOf(
                                "shortPlan" to
                                    buildJsonObject {
                                        put("day", 2)
                                        put("days", 5)
                                        put("focus", "mockAndReview")
                                        put("mockDate", null as String?)
                                    },
                            ),
                    ),
                "mock-funding" to
                    day(
                        blocks = lessons(3),
                        next = 0,
                        today =
                            mapOf(
                                "mockFunding" to
                                    buildJsonObject {
                                        put("mockDate", "2026-10-31")
                                        put("mockMinutes", 180)
                                        put("setAsideMinutes", 20)
                                    },
                            ),
                    ),
                "done-up-next" to doneWithUpNext(),
                "done-extras" to doneWithExtras(),
                "rest" to day(blocks = emptyList(), next = null, dailyGoal = 0, extra = mapOf("state" to "rest")),
                "exam-over" to
                    day(
                        blocks = emptyList(),
                        next = null,
                        dailyGoal = 0,
                        extra = mapOf("state" to "rest"),
                        today =
                            mapOf(
                                "progress" to
                                    buildJsonObject {
                                        put("measure", "preparation")
                                        put(
                                            "status",
                                            buildJsonObject {
                                                put("kind", "pastDate")
                                                put("lessons", 4)
                                            },
                                        )
                                        put("value", 0.62)
                                        put("weekGain", 0)
                                    },
                            ),
                    ),
                "waiting" to day(blocks = emptyList(), next = null, extra = mapOf("emptyDay" to "lessonsComing", "state" to "waiting")),
                "time-left" to
                    day(
                        blocks = lessons(3),
                        next = 0,
                        today =
                            mapOf(
                                "progress" to
                                    buildJsonObject {
                                        put("measure", "preparation")
                                        put(
                                            "status",
                                            buildJsonObject {
                                                put("kind", "needsAdjusting")
                                                put("options", buildJsonArray { add(JsonPrimitive("addTime")) })
                                            },
                                        )
                                        put("value", 0.42)
                                        put("weekGain", 0.03)
                                    },
                            ),
                    ),
            )
        }

        fun block(
            position: Int,
            kind: String = "learn",
            title: String? = "Lesson ${position + 1}",
            status: String = "pending",
            minutes: Int = 6,
            extra: Map<String, Any?> = emptyMap(),
        ): JsonObject =
            fixture(
                "study-block",
                "id" to "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c%04d".format(Locale.ROOT, position),
                "kind" to kind,
                "screen" to (if (kind == "learn") "lesson" else "session"),
                "lessonId" to (if (kind == "learn") "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3d%04d".format(Locale.ROOT, position) else null),
                "position" to position,
                "status" to status,
                "title" to title,
                "estimatedMinutes" to minutes,
                "canDo" to (if (kind == "learn") "Explain how cells divide" else null),
                *extra.toList().toTypedArray(),
            )

        /**
         * A narrow goal's day: the next lesson says what it settles in the learner's question. [alone] leaves it no
         * subject or test, so the sentence is its only line under the title.
         */
        fun narrowGoalDay(alone: Boolean = false): TodayRead.Day {
            val subject = if (alone) emptyMap() else mapOf("subject" to "Hematology")
            return day(
                blocks =
                    listOf(
                        block(
                            0,
                            title = "Suspect anemia in heart failure",
                            status = "completed",
                            minutes = 4,
                            extra = if (alone) emptyMap() else mapOf("subject" to "Cardiology"),
                        ),
                        block(
                            1,
                            title = "What ferritin measures",
                            minutes = 4,
                            extra =
                                subject +
                                    mapOf(
                                        "canDo" to "Read a ferritin result",
                                        "goalConnection" to
                                            "Ferritin is how you tell iron deficiency apart in heart failure, where inflammation raises it.",
                                        "canTestOut" to !alone,
                                        "chapterId" to "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2e01",
                                    ),
                        ),
                        block(
                            2,
                            title = "Transferrin saturation",
                            minutes = 4,
                            extra =
                                subject +
                                    mapOf(
                                        "goalConnection" to "It catches iron deficiency that a normal ferritin hides in heart failure.",
                                    ),
                        ),
                        block(3, kind = "review", title = null, minutes = 3, extra = mapOf("capsules" to capsules(), "questions" to 6)),
                    ),
                next = 1,
                dailyGoal = 12,
            )
        }

        fun lessons(
            count: Int,
            done: Int = 0,
        ) = (0 until count).map { block(it, status = if (it < done) "completed" else "pending") }

        fun allSkippedDay(today: Map<String, Any?> = emptyMap()) =
            day(
                blocks = (0 until 3).map { block(it, status = "skipped", extra = mapOf("skip" to "putBack")) },
                next = null,
                extra = mapOf("state" to "ahead"),
                today = today,
                studiedToday = 0,
            )

        fun day(
            blocks: List<JsonObject>,
            next: Int?,
            dailyGoal: Int = 45,
            unopened: Boolean = false,
            extra: Map<String, Any?> = emptyMap(),
            today: Map<String, Any?> = emptyMap(),
            studiedToday: Int = 22,
        ): TodayRead.Day {
            // Core's count: day blocks only, skipped ones in neither number.
            val dayBlocks = blocks.filter { it["extra"]?.toString() != "true" && it["status"]?.toString() != "\"skipped\"" }
            val bar = dayBlocks.count { it["status"]?.toString() == "\"completed\"" } to dayBlocks.size
            val todayDone = extra["state"] == "done"
            val minutes =
                buildJsonObject {
                    put("dailyGoal", dailyGoal)
                    put("done", 0)
                    put("left", dailyGoal)
                    put("planned", dailyGoal)
                }
            val week =
                buildJsonObject {
                    put(
                        "days",
                        buildJsonArray {
                            // Monday done, Tuesday not studied, today as far as its blocks go.
                            listOf(
                                WeekFixture("2026-10-26", "study", 45, 3, 3),
                                WeekFixture("2026-10-27", "study", 0, 0, 0),
                                WeekFixture("2026-10-28", "study", studiedToday, bar.first, bar.second, todayDone),
                                WeekFixture("2026-10-29", "study", 0, 0, 0),
                                WeekFixture("2026-10-30", "study", 0, 0, 0),
                                WeekFixture("2026-10-31", "study", 0, 0, 0),
                                WeekFixture("2026-11-01", "rest", 0, 0, 0),
                            ).forEach { day ->
                                add(
                                    buildJsonObject {
                                        put("completed", day.completed)
                                        put("date", day.date)
                                        put("goalMinutes", if (day.kind == "rest") 0 else dailyGoal)
                                        put("hitGoal", day.done || (day.total > 0 && day.completed == day.total))
                                        put("isToday", day.date == "2026-10-28")
                                        put("kind", day.kind)
                                        put("minutes", day.minutes)
                                        put("studied", day.minutes > 0)
                                        put("total", day.total)
                                    },
                                )
                            }
                        },
                    )
                    put("nextStudyDate", "2026-10-29")
                }
            val sessionBlocks = if (unopened) blocks.map { JsonObject(it - "id") } else blocks
            val session =
                fixture(
                    if (unopened) "unstarted-study-day" else "study-session",
                    "status" to if (unopened) "unstarted" else "active",
                    "blocks" to JsonArray(sessionBlocks),
                    "nextPosition" to next,
                    "minutes" to minutes,
                    "sessionBar" to
                        buildJsonObject {
                            put("completed", bar.first)
                            put("total", bar.second)
                        },
                    "week" to week,
                    "goalId" to "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d01",
                    "state" to "underway",
                    *extra.toList().toTypedArray(),
                )
            val goal =
                buildJsonObject {
                    put("dateEstimated", false)
                    put("daysLeft", 41)
                    put("id", "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d01")
                    put("kind", "exam")
                    put("targetDate", "2026-12-08")
                    put("title", "ENEM 2026")
                    put("displayName", "ENEM")
                }
            val progress =
                buildJsonObject {
                    put("measure", "preparation")
                    put("status", buildJsonObject { put("kind", "onTrack") })
                    put("value", 0.42)
                    put("weekGain", 0.03)
                }
            val challenge =
                buildJsonObject {
                    put("access", "open")
                    put("call", false)
                    put("date", "2026-10-31")
                    put("kind", "mixed")
                    put("planItemId", "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d99")
                    put("questions", 12)
                    put("timeLimitMinutes", 20)
                    put("title", null as String?)
                }
            val read =
                decodeFixture<Today>(
                    "today",
                    "session" to session,
                    "goal" to goal,
                    "progress" to progress,
                    "weeklyChallenge" to challenge,
                    *today.toList().toTypedArray(),
                )
            return TodayRead.Day(read, read.session.toDayView())
        }

        fun capsules(): JsonElement =
            buildJsonArray {
                listOf("1.2 Cell membrane", "2 Mitosis", "Photosynthesis", "Genetics").forEach { title ->
                    add(
                        buildJsonObject {
                            put("format", "rapidFire")
                            put("key", title)
                            put("lessonId", null as String?)
                            put("opened", false)
                            put("questions", 3)
                            put("title", title)
                        },
                    )
                }
            }

        fun unopened() =
            day(
                blocks =
                    listOf(
                        block(0, kind = "review", title = null, minutes = 8, extra = mapOf("capsules" to capsules(), "questions" to 14)),
                    ) +
                        (1..7).map { block(it, extra = if (it == 2) mapOf("subject" to "Biologia") else emptyMap()) } +
                        block(
                            8,
                            kind = "checkpoint",
                            title = "Phase 1: Cells",
                            minutes = 10,
                            extra =
                                mapOf(
                                    "waitReason" to "lessons",
                                    "questions" to 12,
                                ),
                        ),
                next = 0,
                unopened = true,
                extra = mapOf("freshStart" to "newWeek", "lessonsComing" to true),
                today = mapOf("studiedToday" to false),
            )

        fun started() =
            day(
                blocks =
                    listOf(
                        block(
                            0,
                            kind = "review",
                            title = null,
                            status = "completed",
                            extra =
                                mapOf(
                                    "capsules" to capsules(),
                                    "questions" to 14,
                                ),
                        ),
                        block(1, status = "completed"),
                        block(2, status = "skipped"),
                        block(
                            3,
                            kind = "practice",
                            title = null,
                            status = "active",
                            minutes = 10,
                            extra =
                                mapOf(
                                    "questions" to 10,
                                    "answered" to 4,
                                ),
                        ),
                        block(4),
                        block(5),
                    ),
                next = 3,
                extra = mapOf("missions" to missions(), "fullMeal" to fullMeal()),
            )

        fun missions(): JsonElement =
            buildJsonArray {
                add(
                    buildJsonObject {
                        put("done", 1)
                        put("kind", "review")
                        put("status", "done")
                        put("total", 1)
                    },
                )
                add(
                    buildJsonObject {
                        put("done", 0)
                        put("kind", "somethingNew")
                        put("status", "todo")
                        put("total", 1)
                        put("minutes", 6)
                        putJsonObject("opens") {
                            put("kind", "block")
                            put("blockId", "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c0004")
                        }
                    },
                )
                add(
                    buildJsonObject {
                        put("done", 0)
                        put("kind", "askBuddy")
                        put("status", "todo")
                        put("total", 1)
                        put("minutes", 2)
                        putJsonObject("opens") { put("kind", "buddy") }
                    },
                )
            }

        fun fullMeal() =
            buildJsonObject {
                put("bonus", 20)
                put("earned", false)
                put("ready", false)
            }

        /**
         * The day's three lessons done, then Keep learning: one extra lesson done, an extra practice and
         * an extra lesson still to go. The day stays done.
         */
        fun doneWithExtras(): TodayRead.Day {
            val extra = mapOf("extra" to true)
            return day(
                blocks =
                    lessons(3, done = 3) +
                        block(3, title = "Meiosis", status = "completed", minutes = 7, extra = extra) +
                        block(4, kind = "practice", title = null, minutes = 10, extra = extra + ("questions" to 10)) +
                        block(5, title = "Genetic code", minutes = 6, extra = extra),
                next = 4,
                extra =
                    mapOf(
                        "state" to "done",
                        "status" to "active",
                        "minutes" to
                            buildJsonObject {
                                put("dailyGoal", 45)
                                put("done", 45)
                                put("left", 0)
                                put("planned", 45)
                            },
                    ),
                studiedToday = 53,
            )
        }

        fun examEveDay(mock: Boolean): TodayRead.Day {
            val block =
                if (mock) {
                    block(
                        0,
                        kind = "checkpoint",
                        title = null,
                        status = "completed",
                        minutes = 20,
                        extra =
                            mapOf(
                                "screen" to "challenge",
                                "checkpoint" to
                                    buildJsonObject {
                                        put("kind", "weekly")
                                        put("phase", null as String?)
                                        put("rematch", false)
                                        put("mock", true)
                                        put(
                                            "mockIdentity",
                                            buildJsonObject {
                                                put("day", null as Int?)
                                                put("fullLength", true)
                                            },
                                        )
                                        put("call", false)
                                        put("passMark", 0)
                                        put("timeLimitMinutes", 20)
                                    },
                            ),
                    )
                } else {
                    val maps =
                        buildJsonArray {
                            repeat(8) { index ->
                                add(
                                    buildJsonObject {
                                        put("chapterId", "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d0$index")
                                        put("lessonId", null as String?)
                                    },
                                )
                            }
                        }
                    block(0, kind = "review", title = null, extra = mapOf("maps" to maps))
                }
            val read =
                day(
                    blocks = listOf(block),
                    next = if (mock) null else 0,
                    studiedToday = if (mock) 20 else 0,
                    extra =
                        if (mock) {
                            mapOf(
                                "state" to "done",
                                "status" to "completed",
                                "extraTime" to
                                    buildJsonObject {
                                        put("available", true)
                                        put("lessons", buildJsonArray {})
                                        put("maps", 8)
                                        put("minutes", 10)
                                        put("reason", null as String?)
                                    },
                            )
                        } else {
                            emptyMap()
                        },
                    today =
                        mapOf(
                            "notice" to "exam",
                            "exam" to
                                fixture(
                                    "exam-moment",
                                    "stage" to "dayBefore",
                                    "dayBefore" to if (mock) "mock" else "light",
                                    "examName" to "ENEM",
                                    "day" to
                                        buildJsonObject {
                                            put("date", "2026-10-29")
                                            put("label", null as String?)
                                            put("startTime", null as String?)
                                        },
                                ),
                        ),
                )
            return read.copy(
                today = read.today.copy(goal = read.today.goal.copy(daysLeft = 1, targetDate = kotlinx.datetime.LocalDate(2026, 10, 29))),
            )
        }

        fun doneWithUpNext(): TodayRead.Day {
            val extraTime =
                buildJsonObject {
                    put("available", true)
                    put(
                        "lessons",
                        buildJsonArray {
                            listOf("Meiosis" to 7, "Genetic code" to 6, "Proteins" to 8).forEach { (title, minutes) ->
                                add(
                                    buildJsonObject {
                                        put("minutes", minutes)
                                        put("title", title)
                                    },
                                )
                            }
                        },
                    )
                    put("minutes", 10)
                    put("reason", null as String?)
                }
            return day(blocks = lessons(3, done = 3), next = null, extra = mapOf("extraTime" to extraTime, "state" to "done"))
        }
    }
}

private data class WeekFixture(
    val date: String,
    val kind: String,
    val minutes: Int,
    val completed: Int,
    val total: Int,
    val done: Boolean = false,
)
