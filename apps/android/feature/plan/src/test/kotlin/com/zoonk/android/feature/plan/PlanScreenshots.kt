package com.zoonk.android.feature.plan

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.conversation.callStarter
import com.zoonk.android.feature.goalcontent.examSyllabus
import com.zoonk.android.feature.language.languageProgress
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ExamChoice
import com.zoonk.api.models.ExamChoiceLeftOut
import com.zoonk.api.models.ExamChoiceOptionsInner
import com.zoonk.api.models.GoalAudience
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.PathBase
import com.zoonk.api.models.PathChapter
import com.zoonk.api.models.PathExamDate
import com.zoonk.api.models.PathNextLevelOffer
import com.zoonk.api.models.PathPhase
import com.zoonk.api.models.PathPhaseCheckpoint
import com.zoonk.api.models.PathPlanChangePreview
import com.zoonk.api.models.PathSyllabus
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanAreasInner
import com.zoonk.api.models.PlanCertificates
import com.zoonk.api.models.PlanPlacementTest
import com.zoonk.api.models.SkillOutline
import com.zoonk.api.models.SkillOutlineChapter
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.serialization.decodeFromString
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.UUID

/** Review screenshots of the Plan, written only with `-Pzoonk.shots=<folder>`. No goldens. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class PlanScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun placementPhone() = capture("plan-placement-phone", placementTest = LEARN_TEST_START)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun placementPhoneDark() = capture("plan-placement-phone-dark", dark = true, placementTest = LEARN_TEST_RESULT)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun testOutUndonePhone() = captureTestOutUndone("plan-testout-undone-phone-light", dark = false)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun testOutUndonePhoneDark() = captureTestOutUndone("plan-testout-undone-phone-dark", dark = true)

    private fun captureTestOutUndone(
        name: String,
        dark: Boolean,
    ) {
        val change = planChange(status = "undone").copy(kind = "testedOut", lessonsKnown = 1)
        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                Surface {
                    TestedOutChangeCard(change, undone = false, saving = false, failed = false, onUndo = {})
                }
            }
        }
        compose.waitForIdle()
        write(name, compose.onRoot().captureRender().asAndroidBitmap())
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun placementTablet() = capture("plan-placement-tablet", placementTest = LEARN_TEST_CONTINUE)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-night-xhdpi")
    fun placementTabletDark() = capture("plan-placement-tablet-dark", dark = true, placementTest = LEARN_TEST_RESULT)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun languagePlacementPhone() = capture("plan-language-placement-phone", placementTest = LANGUAGE_TEST_RESULT)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun languagePlacementPhoneDark() = capture("plan-language-placement-phone-dark", dark = true, placementTest = LANGUAGE_TEST_RESULT)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun languagePlacementTablet() = capture("plan-language-placement-tablet", placementTest = LANGUAGE_TEST_RESULT)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-night-xhdpi")
    fun languagePlacementTabletDark() = capture("plan-language-placement-tablet-dark", dark = true, placementTest = LANGUAGE_TEST_RESULT)

    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun phone() = capture("plan-phone")

    @Test
    @Config(qualifiers = "w411dp-h1900dp-night-xxhdpi")
    fun phoneDarkMoreContrast() = capture("plan-phone-dark-more-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h1900dp-night-xxhdpi")
    fun phoneDark() = capture("plan-phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h3200dp-xhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("plan-phone-font200")
    }

    @Test
    @Config(qualifiers = "de-w411dp-h3200dp-xhdpi")
    fun phoneInGermanAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("plan-phone-de-font200")
    }

    @Test
    @Config(qualifiers = "w700dp-h1600dp-xhdpi")
    fun medium() = capture("plan-medium")

    @Test
    @Config(qualifiers = "w700dp-h3200dp-xhdpi")
    fun mediumAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("plan-medium-font200")
    }

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun expanded() = capture("plan-expanded")

    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun startedPhaseBeforeTheCurrentPhone() = capture("plan-started-phase-phone", exam = startedPhaseBeforeTheCurrent())

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun startedPhaseBeforeTheCurrentExpanded() = capture("plan-started-phase-expanded", exam = startedPhaseBeforeTheCurrent())

    /** The first phase half studied while the second is the one the learner is in. */
    private fun startedPhaseBeforeTheCurrent(): PlanPageState {
        val plan = learnPlan()
        val first = plan.phases.first()
        val started =
            first.copy(
                state = PathPhase.State.UPCOMING,
                lessonsDone = 3,
                chapters = first.chapters.map { it.copy(state = PathChapter.State.UPCOMING, lessonsDone = 3) },
                checkpoint = first.checkpoint?.copy(state = PathPhaseCheckpoint.State.UPCOMING),
            )
        return page().copy(plan = plan.copy(phases = listOf(started) + plan.phases.drop(1)))
    }

    @Test
    @Config(qualifiers = "w852dp-h1600dp-xhdpi")
    fun openBook() {
        show()
        compose.unfoldBook(folds)
        compose.waitForIdle()
        write("plan-open-book", compose.onRoot().captureRender().asAndroidBitmap())
    }

    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun examPhone() = capture("plan-exam-phone", exam = examPage(DATED))

    @Test
    @Config(qualifiers = "w411dp-h3200dp-xhdpi")
    fun examPhoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("plan-exam-phone-font200", exam = examPage(DATED))
    }

    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun examWithASubjectTakenOutPhone() =
        capture(
            "plan-exam-subject-taken-out-phone",
            exam =
                examPage(DATED).let {
                    val takenOut = area("Spanish").replace("\"skipped\":false", "\"skipped\":true")
                    val areas = ApiJson.decodeFromString<List<PlanAreasInner>>("[${area("Natural sciences")},$takenOut]")
                    it.copy(plan = it.plan.copy(areas = areas))
                },
            structure = examSyllabus(),
        )

    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun examWithoutADatePhone() = capture("plan-exam-no-date-phone", exam = examPage(null))

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun examExpanded() = capture("plan-exam-expanded", exam = examPage(DATED))

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun examChoiceOneTablet() = captureExamChoice("exam-choice-one", "ENEM", "Foreign language", listOf("English", "Spanish"), take = 1)

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun examChoiceTwoTablet() =
        captureExamChoice(
            "exam-choice-two",
            "EXANI-II",
            "Subject modules",
            listOf("Biology", "Chemistry", "Law", "Premedicine", "Experimental sciences", "Social sciences"),
            take = 2,
            fixedPicks = listOf(listOf("Premedicine"), listOf("Experimental sciences", "Social sciences")),
        )

    private fun captureExamChoice(
        scenario: String,
        title: String,
        group: String,
        options: List<String>,
        take: Long,
        fixedPicks: List<List<String>> = emptyList(),
    ) {
        val page = examPage(DATED, title = title)
        val choice =
            ExamChoice(
                group = group,
                leftOut = ExamChoiceLeftOut(examPoints = null, examQuestions = null, name = group, points = null, questions = null),
                options =
                    options.map {
                        ExamChoiceOptionsInner(
                            fixedPick =
                                fixedPicks.find { pick ->
                                    it in pick
                                },
                            name = it,
                            shortName = null,
                        )
                    },
                required = false,
                section = "Day 1",
                subjects = emptyList(),
                take = take,
                unavailable = if (take == 1L) listOf("French") else null,
            )
        val syllabus = examSyllabus()
        show(
            exam = page.copy(plan = page.plan.copy(examChoices = listOf(choice))),
            structure = syllabus.copy(subjects = syllabus.subjects.filterNot { it.name == "Spanish" }),
        )
        write("plan-$scenario-tablet", compose.onRoot().captureRender(scenario = scenario).asAndroidBitmap())
    }

    @Test
    @Config(qualifiers = "w411dp-h3000dp-xxhdpi")
    fun examWithStrategyPhone() =
        capture("plan-exam-with-strategy-phone", exam = examPage(DATED), structure = examSyllabus(strategy = true))

    @Test
    @Config(qualifiers = "w700dp-h2400dp-xhdpi")
    fun examWithStrategyMedium() =
        capture("plan-exam-with-strategy-medium", exam = examPage(DATED), structure = examSyllabus(strategy = true))

    @Test
    @Config(qualifiers = "w411dp-h1900dp-night-xxhdpi")
    fun examPhoneDark() = capture("plan-exam-phone-dark", dark = true, exam = examPage(DATED))

    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun examEstimatedPhone() = capture("plan-exam-estimated-phone", exam = examPage(ESTIMATED))

    @Test
    @Config(qualifiers = "w411dp-h1900dp-night-xxhdpi")
    fun examWithoutADatePhoneDark() = capture("plan-exam-no-date-phone-dark", dark = true, exam = examPage(null))

    @Test
    @Config(qualifiers = "w411dp-h3200dp-xhdpi")
    fun examWithoutADatePhoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("plan-exam-no-date-phone-font200", exam = examPage(null))
    }

    /** The date sheet the exam's date, or Add exam date, opens: the notice's day offered first when the learner hasn't picked one. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun examDateSheetPhone() = captureExamDateSheet("plan-exam-date-sheet-phone", DATED)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun examDateSheetPhoneDark() = captureExamDateSheet("plan-exam-date-sheet-phone-dark", NOTICE_ONLY, dark = true)

    @Test
    @Config(qualifiers = "w411dp-h1800dp-xhdpi")
    fun examDateSheetPhoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureExamDateSheet("plan-exam-date-sheet-phone-font200", DATED)
    }

    private fun captureExamDateSheet(
        name: String,
        date: String,
        dark: Boolean = false,
    ) {
        val examDate = ApiJson.decodeFromString<PathExamDate>(date)
        compose.setContent {
            ZoonkTheme(darkTheme = dark) { Surface { ExamDateSheet(examDate, onPick = {}, onDismiss = {}) } }
        }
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

    /**
     * A finished goal: the path all done, the next level offered where the plan's suggestions show. Its lessons are for
     * professionals, yet the row that changes that is gone with "Adjust plan": nothing is left to adjust.
     */
    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun finishedPhone() = capture("plan-finished-phone", exam = finishedPage())

    @Test
    @Config(qualifiers = "w411dp-h1900dp-night-xxhdpi")
    fun finishedPhoneDark() = capture("plan-finished-phone-dark", dark = true, exam = finishedPage())

    @Test
    @Config(qualifiers = "w411dp-h3200dp-xhdpi")
    fun finishedPhoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("plan-finished-phone-font200", exam = finishedPage())
    }

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun finishedExpanded() = capture("plan-finished-expanded", exam = finishedPage())

    /** The same goal before it's finished: its lessons for professionals show as a row under the meter. */
    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun professionalsPhone() = capture("plan-professionals-phone", exam = professionalsPage(learnPlan()))

    private fun finishedPage(): PlanPageState {
        val plan =
            learnPlan().let { plan ->
                plan.copy(
                    state = Plan.State.FINISHED,
                    next = ApiJson.decodeFromString<PathNextLevelOffer>(NEXT_LEVEL),
                    numbers = plan.numbers.copy(studied = plan.numbers.total),
                    phases =
                        plan.phases.map { phase ->
                            phase.copy(
                                state = PathPhase.State.DONE,
                                lessonsDone = phase.lessonsTotal,
                                checkpoint = phase.checkpoint?.copy(state = PathPhaseCheckpoint.State.DONE),
                                chapters =
                                    phase.chapters.map { chapter ->
                                        chapter.copy(
                                            state = PathChapter.State.DONE,
                                            lessonsDone = chapter.lessonsTotal,
                                            cells = chapter.cells?.map { PathChapter.Cells.DONE },
                                        )
                                    },
                            )
                        },
                )
            }
        return professionalsPage(plan)
    }

    private fun professionalsPage(plan: Plan): PlanPageState {
        val professionals = GoalAudience(GoalAudience.Built.PRACTITIONER, choice = null, GoalAudience.Rebuild.NONE, switching = null)
        return PlanPageState(learnerSummary().goals.first().copy(audience = professionals), plan, learnerSummary())
    }

    /** The exam's plan: its date, or the way to add one, at the top, the preparation bar, and the path to the exam. */
    private fun examPage(
        date: String?,
        title: String = "ENEM",
    ): PlanPageState {
        val summary = learnerSummary(kind = "exam", title = title)
        val plan =
            learnPlan().let { plan ->
                plan.copy(
                    phases = plan.phases.map { it.asEnem() },
                    examDate = ApiJson.decodeFromString<PathExamDate>(date ?: UNKNOWN_DATE),
                )
            }
        return PlanPageState(summary.goals.first(), plan, summary)
    }

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-night-xhdpi")
    fun expandedDark() = capture("plan-expanded-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h900dp-xxhdpi")
    fun phonePaused() = capture("plan-paused-phone", paused = true)

    @Test
    @Config(qualifiers = "w411dp-h900dp-night-xxhdpi")
    fun phonePausedDark() = capture("plan-paused-phone-dark", dark = true, paused = true)

    @Test
    @Config(qualifiers = "w411dp-h1800dp-xhdpi")
    fun phonePausedAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("plan-paused-phone-font200", paused = true)
    }

    @Test
    @Config(qualifiers = "w411dp-h900dp-xxhdpi")
    fun phonePausedAtTheGoalLimit() = capture("plan-paused-limit-phone", paused = true, failure = ResumeFailure.GoalLimit)

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun expandedPaused() = capture("plan-paused-expanded", paused = true)

    @Test
    @Config(qualifiers = "w411dp-h900dp-xxhdpi")
    fun phoneExamOver() = capture("plan-exam-over-phone", examOver = true)

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun expandedExamOver() = capture("plan-exam-over-expanded", examOver = true)

    /** Robolectric copies only the activity's window, so a sheet's content is drawn here as it shows in its sheet. */
    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun sheetContents() {
        val page = page()
        val sheets: Map<String, @Composable ColumnScope.(PlanLinks) -> Unit> =
            mapOf(
                "plan-sheet-progress" to
                    { links -> PreparationDetails(Standing.Progress(progress(), done = 13, known = 0, total = 46), links) },
                "plan-sheet-preparation-review" to
                    { links ->
                        PreparationDetails(
                            Standing.Preparation(
                                progress(
                                    mocks = """{"kind":"fullReviews","taken":0,"value":0}""",
                                    rule = "examWeighted",
                                    fading = 0,
                                ),
                            ),
                            links,
                        )
                    },
                "plan-sheet-preparation-reviewed" to
                    { links ->
                        PreparationDetails(
                            Standing.Preparation(progress(mocks = """{"kind":"fullReviews","taken":2,"value":0.5}""")),
                            links,
                        )
                    },
                "09-score-before" to { links -> PreparationDetails(Standing.Preparation(withWritten(WRITTEN_BEFORE)), links) },
                "09-score-before-levels" to { links -> PreparationDetails(Standing.Preparation(withWritten(WRITTEN_LEVELS)), links) },
                "10-score-after" to { links -> PreparationDetails(Standing.Preparation(withWritten(WRITTEN_AFTER)), links) },
                "10b-score-below-minimum" to { links -> PreparationDetails(Standing.Preparation(withWritten(WRITTEN_BELOW)), links) },
                "10c-score-overlaps-minimum" to { links -> PreparationDetails(Standing.Preparation(withWritten(WRITTEN_OVERLAPS)), links) },
                "10d-score-unmeasured-estimate" to
                    { links -> PreparationDetails(Standing.Preparation(withWritten(WRITTEN_UNMEASURED)), links) },
                "plan-change-diff" to
                    { _ ->
                        PlanEffectDiff(planChange(effect = effect(removed = 3)).effect)
                        PlanEffectDiff(
                            planChange(
                                effect = effect(added = 2),
                            ).effect,
                        )
                    },
            )
        // The titles the Plan's number sheets draw over these contents.
        val sheetTitles: Map<String, @Composable () -> String> =
            mapOf(
                "plan-sheet-progress" to { stringResource(R.string.plan_your_progress) },
                "plan-sheet-preparation-review" to { stringResource(R.string.plan_your_preparation) },
                "plan-sheet-preparation-reviewed" to { stringResource(R.string.plan_your_preparation) },
                "09-score-before" to { stringResource(R.string.plan_your_preparation) },
                "09-score-before-levels" to { stringResource(R.string.plan_your_preparation) },
                "10-score-after" to { stringResource(R.string.plan_your_preparation) },
                "10b-score-below-minimum" to { stringResource(R.string.plan_your_preparation) },
            )
        var shown by mutableStateOf(sheets.keys.first())
        compose.setContent {
            val links =
                PlanLinks(
                    rememberAppNavigator(),
                    page,
                    writeNow =
                        com.zoonk.android.feature.goalcontent
                            .WriteNow(false, false) {},
                )
            ZoonkTheme {
                Surface(color = MaterialTheme.colorScheme.surfaceContainerLow) {
                    val title = sheetTitles[shown]?.invoke()
                    if (title != null) {
                        DetailsSheetBody(title, Modifier.padding(24.dp)) { sheets.getValue(shown)(this, links) }
                    } else {
                        Column(Modifier.padding(24.dp), verticalArrangement = Arrangement.spacedBy(28.dp)) {
                            sheets.getValue(shown)(this, links)
                        }
                    }
                }
            }
        }
        sheets.keys.forEach { name ->
            shown = name
            compose.waitForIdle()
            write(name, compose.onRoot().captureRender().asAndroidBitmap())
        }
    }

    /** An exam whose written part is half its score: the objective estimate with the written part's projection. */
    private fun withWritten(projection: String): com.zoonk.api.models.GoalProgress {
        val progress = progress(mocks = """{"kind":"mockExams","taken":1,"value":0.65}""")
        val written =
            com.zoonk.api.ApiJson
                .decodeFromString(
                    com.zoonk.api.models.WrittenProjection
                        .serializer(),
                    projection,
                )
        val estimate =
            com.zoonk.api.models
                .EstimatedScore(false, 68.0, 62.0, 1, com.zoonk.api.models.EstimatedScore.Scale.PERCENT)
        return progress.copy(preparation = progress.preparation?.copy(writtenProjection = written, estimatedScore = estimate))
    }

    /** A far topic's sheet in each state, driven through its view model as the sheet is. */
    @Test
    @Config(qualifiers = "w411dp-h900dp-xxhdpi")
    fun farTopic() = captureFarTopic("")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun farTopicTablet() = captureFarTopic("-tablet")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun farTopicAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureFarTopic("-font200")
    }

    private fun captureFarTopic(suffix: String) {
        val api = FakePlanApi()
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val store = PlanStore(api, AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)))
        val topics = FarTopicViewModel(store, UUID.fromString(GOAL))
        val topic = FarTopic(UUID.fromString(FAR_SKILL), "Comparar potências e ordens de grandeza", lessons = 11)
        val available = { SkillOutline(emptyList(), SkillOutline.Status.AVAILABLE) }
        compose.setContent {
            val navigator = rememberAppNavigator()
            ZoonkTheme {
                FarTopicSheet(topics, navigator, onChapter = {})
            }
        }

        fun shot(
            name: String,
            setUp: () -> Unit,
        ) {
            compose.runOnIdle(setUp)
            compose.waitForIdle()
            write(
                "far-topic-$name$suffix",
                compose
                    .onAllNodes(isRoot())
                    .onLast()
                    .captureRender()
                    .asAndroidBitmap(),
            )
            compose.onNodeWithContentDescription(appString(R.string.plan_editor_close)).tapForRender()
            compose.waitForIdle()
            check(topics.sheet.value == null)
        }

        api.outlineReadGate = CompletableDeferred()
        shot("loading") { topics.open(topic) }
        api.outlineReadGate?.complete(Unit)
        api.outlineReadGate = null
        shot("available") { topics.open(topic) }
        shot("writing") {
            api.outline = { SkillOutline(emptyList(), SkillOutline.Status.WRITING) }
            topics.open(topic)
        }
        shot("ready") {
            api.outline = {
                SkillOutline(
                    listOf(
                        SkillOutlineChapter(
                            UUID.fromString(CHAPTER_NEXT),
                            "Comparar e estimar grandezas numéricas usando a notação científica e as potências de dez",
                        ),
                        SkillOutlineChapter(UUID.fromString(CHAPTER_LATER), "Avaliar juros simples e compostos"),
                    ),
                    SkillOutline.Status.READY,
                )
            }
            topics.open(topic)
        }
        shot("refused") {
            api.outline = available
            api.writeOutline = {
                throw ApiException(
                    ApiError.Unavailable,
                    "USAGE_LIMIT_REACHED",
                    402,
                    ApiJson.parseToJsonElement("""{"limit":{"period":"day","tier":"free"}}"""),
                )
            }
            topics.open(topic)
            topics.request()
        }
        shot("unreachable") {
            api.outline = { throw ApiException(ApiError.Network) }
            topics.open(topic)
        }
        shot("nothing-left") {
            api.outline = available
            api.writeOutline = { throw ApiException(ApiError.Unavailable, status = 422) }
            topics.open(topic)
            topics.request()
        }
    }

    @Test
    @Config(qualifiers = "w411dp-h2600dp-xxhdpi")
    fun editor() = captureEditor("plan-editor")

    @Test
    @Config(qualifiers = "w411dp-h2600dp-night-xxhdpi")
    fun editorDarkMoreContrast() = captureEditor("plan-editor-dark-more-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h4400dp-xhdpi")
    fun editorAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureEditor("plan-editor-font200")
    }

    /** The side panel's content at its width; Robolectric copies only the activity's window. */
    @Test
    @Config(qualifiers = "w400dp-h2600dp-xxhdpi")
    fun editorPanel() = captureEditor("plan-editor-panel", panel = true)

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun slot() = captureSlot("phone")

    @Test
    @Config(qualifiers = "w411dp-h1500dp-night-xxhdpi")
    fun slotDark() = captureSlot("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h1500dp-night-xxhdpi")
    fun slotDarkMoreContrast() = captureSlot("phone-dark-more-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h2600dp-xhdpi")
    fun slotAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureSlot("phone-font200")
    }

    /** Each item as a line and as the panel it is beside the page (also what its sheet shows), one picture each. */
    private fun captureSlot(
        suffix: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
    ) {
        val learn = learnerSummary()
        val exam = learnerSummary(kind = "exam", title = "ENEM")
        val oneLanguage = plan(""""examChoices":[$LANGUAGE_CHOICE]""")
        val twoModules = plan(""""examChoices":[${MODULES_CHOICE.replace(""""subjects":["Biología"]""", """"subjects":[]""")}]""")
        val change = planChange(operations = """[{"kind":"setFullCourse","fullCourse":true}]""", effect = effect(added = 14))
        val choiceItem = SlotItem.Choice(oneLanguage.examChoices.first())

        fun finished(next: String?) = plan(""""state":"finished","next":${next ?: "null"}""")

        fun certificates(json: String) = ApiJson.decodeFromString<PlanCertificates>(json)
        val unclaimed = certificates("""{"earned":[],"unclaimed":[{"courseLevel":null}]}""")
        val levelUnclaimed = certificates("""{"earned":[],"unclaimed":[{"courseLevel":"beginner"}]}""")
        val oneEarned = certificates("""{"earned":[{"code":"K7QF2M9XHD4P","courseLevel":null,"locked":false}],"unclaimed":[]}""")
        val severalLocked =
            certificates(
                """{"earned":[{"code":"K7QF2M9XHD4P","courseLevel":"overview","locked":true},""" +
                    """{"code":"M3Q8R2T7V9WX","courseLevel":"beginner","locked":true}],"unclaimed":[]}""",
            )

        class Shot(
            val plan: Plan,
            val summary: com.zoonk.api.models.LearnerSummary = learn,
            val edits: PlanEdits = PlanEdits(),
            val host: SlotHost = SlotHost(),
            val state: () -> SlotState = { SlotState() },
        )
        val shots =
            mapOf(
                "plan-slot-exam-choice" to Shot(oneLanguage, summary = exam),
                "plan-slot-exam-modules" to Shot(twoModules, summary = exam),
                "plan-slot-exam-modules-saving" to
                    Shot(twoModules, summary = exam, edits = PlanEdits(pending = setOf(PlanPart.ExamChoices))),
                "plan-slot-exam-choice-applied" to
                    Shot(oneLanguage, summary = exam, edits = PlanEdits(changes = mapOf(change.id to EditorChange(change))), state = {
                        SlotState().apply { result = SlotResult(choiceItem, change) }
                    }),
                "plan-slot-exam-choice-undo-failed" to
                    Shot(
                        oneLanguage,
                        summary = exam,
                        edits = PlanEdits(changes = mapOf(change.id to EditorChange(change, undoFailed = true))),
                        state = { SlotState().apply { result = SlotResult(choiceItem, change) } },
                    ),
                "plan-slot-finished" to Shot(finished(NEXT_LEVEL)),
                "plan-slot-finished-aim" to Shot(finished(NEXT_AIM)),
                "plan-slot-finished-related" to Shot(finished(NEXT_RELATED)),
                "plan-slot-finished-nothing-next" to Shot(finished(null)),
                "plan-slot-finished-starting" to Shot(finished(NEXT_LEVEL), host = SlotHost(nextLevel = NextLevelStart.Starting)),
                "plan-slot-finished-certificate" to Shot(finished(NEXT_LEVEL), host = SlotHost(certificates = oneEarned)),
                "plan-slot-finished-certificates-locked" to Shot(finished(NEXT_LEVEL), host = SlotHost(certificates = severalLocked)),
                "plan-slot-finished-claim-failed" to
                    Shot(finished(NEXT_LEVEL), host = SlotHost(certificates = unclaimed, claimFailed = true)),
                "plan-slot-finished-start-failed" to
                    Shot(finished(NEXT_LEVEL), host = SlotHost(certificates = unclaimed, nextLevel = NextLevelStart.Failed)),
                "plan-slot-course-complete" to Shot(plan(), summary = exam, host = SlotHost(certificates = unclaimed)),
                "plan-slot-level-complete" to Shot(plan(), host = SlotHost(certificates = levelUnclaimed)),
                "plan-slot-course-complete-failed" to
                    Shot(plan(), summary = exam, host = SlotHost(certificates = unclaimed, claimFailed = true)),
            )
        var shown by mutableStateOf(shots.keys.first() to SuggestionLayout.Line)
        compose.setContent {
            val navigator = rememberAppNavigator()
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                Surface {
                    val (name, layout) = shown
                    val shot = shots.getValue(name)
                    val page = PlanPageState(shot.summary.goals.first(), shot.plan, shot.summary)
                    androidx.compose.runtime.key(shown) {
                        val state = androidx.compose.runtime.remember { shot.state() }
                        Column(Modifier.padding(16.dp)) {
                            PlanSuggestionSlot(
                                page,
                                shot.edits,
                                PlanLinks(navigator, page),
                                layout = layout,
                                host = shot.host,
                                state = state,
                            )
                        }
                    }
                }
            }
        }
        shots.keys.forEach { name ->
            SuggestionLayout.entries.forEach { layout ->
                shown = name to layout
                compose.waitForIdle()
                write("$name-${layout.name.lowercase()}-$suffix", compose.onRoot().captureRender().asAndroidBitmap())
            }
        }
    }

    private fun captureEditor(
        name: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
        panel: Boolean = false,
    ) {
        val summary = learnerSummary(kind = "exam", title = "ENEM")
        val plan =
            plan(
                """
                "examDate":$DATED,"keepsStudying":false,
                "steering":{"difficultyBias":"harder","lessonsStudied":12,"practiceBias":"balanced","skippedActivities":[]},
                "writtenPractice":{"cadence":"weekly","finalWeeksFrom":"2027-09-01","lessonsBetween":{"biweekly":30,"weekly":15},"parts":["the essay"]},
                $EDITOR_CHOICES
                """.trimIndent(),
            )
        val page = PlanPageState(summary.goals.first(), plan, summary)
        val latest =
            EditorChange(
                planChange(operations = """[{"kind":"setFullCourse","fullCourse":true}]""", effect = effect(added = 14)),
            )
        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                Surface(color = MaterialTheme.colorScheme.surfaceContainerLow) {
                    Column(Modifier.padding(top = 24.dp)) {
                        PlanEditorBody(page.editorState(), PlanEdits(latest = latest), onClose = {}, panel = panel)
                    }
                }
            }
        }
        compose.waitForIdle()
        write(name, compose.onRoot().captureRender().asAndroidBitmap())
    }

    /** The prerequisites' and a tool's sheets, drawn here as they show in their sheets. */
    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun editorSheets() = captureEditorSheets("plan-editor-sheet")

    @Test
    @Config(qualifiers = "w411dp-h1500dp-night-xxhdpi")
    fun editorSheetsDarkMoreContrast() = captureEditorSheets("plan-editor-sheet-dark-more-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h3000dp-xhdpi")
    fun editorSheetsAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureEditorSheets("plan-editor-sheet-font200")
    }

    private fun captureEditorSheets(
        prefix: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
    ) {
        val summary = learnerSummary(kind = "exam", title = "ENEM")
        val page =
            PlanPageState(
                summary.goals.first(),
                plan(
                    """
                    "feasibility":{"coreFits":true,"coveredShare":0.78,"deadline":"2027-11-07","deepensMostAsked":false,"fits":false,
                     "measure":"exam","timeCovers":false},
                    $EDITOR_CHOICES
                    """.trimIndent(),
                ),
                summary,
            )
        val preview =
            ApiJson.decodeFromString<PathPlanChangePreview>(
                """
                {"effect":{"lessonsAdded":6,"lessonsRemoved":0,"topics":["Probabilidade","Estatística"]},"ready":true,"unchanged":false}
                """.trimIndent(),
            )
        val revision = planAdviceRevision(page.plan)
        var advice by mutableStateOf(BasesAdviceAsk(revision, BasesAdviceAsk.Status.Pending))
        var sheet by mutableStateOf("bases")
        var bases by mutableStateOf(BasesDraft())
        var tool by mutableStateOf(ToolDraft("Spreadsheet (Google Sheets or Excel)", choice = null, system = null))
        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                Surface(color = MaterialTheme.colorScheme.surfaceContainerLow) {
                    Column(Modifier.padding(top = 24.dp)) {
                        val edits = PlanEdits(preview = { preview }, basesAdvice = advice)
                        when (sheet) {
                            "bases" -> {
                                BasesChoices(
                                    page.editorState(),
                                    page.plan.bases!!,
                                    edits,
                                    bases,
                                    onDraft = { bases = it },
                                    onDone = {},
                                )
                            }

                            else -> {
                                ToolChoiceForm(page.plan.tools.first(), tool, edits, onDraft = { tool = it }, onDone = {})
                            }
                        }
                    }
                }
            }
        }
        compose.waitForIdle()
        write("$prefix-bases", compose.onRoot().captureRender().asAndroidBitmap())

        // The recommendation the sheet's opening asked for comes in the room every row keeps for it.
        advice = advice.copy(status = BasesAdviceAsk.Status.Answered, recommended = PathBase.Choice.ESSENTIAL)
        compose.waitForIdle()
        write("$prefix-bases-recommended", compose.onRoot().captureRender().asAndroidBitmap())

        compose.onNodeWithText(appString(R.string.plan_base_quick)).tapForRender()
        compose.mainClock.advanceTimeBy(1_000)
        compose.waitForIdle()
        write("$prefix-bases-changed", compose.onRoot().captureRender().asAndroidBitmap())

        sheet = "tool"
        compose.waitForIdle()
        compose.onNodeWithText(appString(R.string.plan_tool_setup)).tapForRender()
        compose.waitForIdle()
        write("$prefix-tool", compose.onRoot().captureRender().asAndroidBitmap())
    }

    /** Where to focus: a save the plan refused because its subjects were renamed while the sheet was open, then the plan as it is now. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun focusSheetRefused() = captureFocusRefused("plan-focus-sheet-refused")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun focusSheetRefusedDarkMoreContrast() =
        captureFocusRefused("plan-focus-sheet-refused-dark-more-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h1800dp-xhdpi")
    fun focusSheetRefusedAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureFocusRefused("plan-focus-sheet-refused-font200")
    }

    private fun captureFocusRefused(
        name: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
    ) {
        val summary = learnerSummary(kind = "exam", title = "ENEM")

        fun page(names: List<String>) =
            PlanPageState(
                summary.goals.first(),
                plan(""""areas":[${names.mapIndexed { index, it -> area(it, focused = index == 1) }.joinToString(",")}]"""),
                summary,
            ).editorState()
        var shown by mutableStateOf(page(listOf("Linguagens", "Matemática", "Natureza", "Humanas")))
        var asker: PlanAsker? = null
        var edits by mutableStateOf(PlanEdits(change = { _, _, asked -> asker = asked }))
        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                Surface(color = MaterialTheme.colorScheme.surfaceContainerLow) {
                    Column(Modifier.padding(top = 24.dp)) {
                        ChooseFocusBody(shown, edits, onFocusTest = {}, onDone = {})
                    }
                }
            }
        }
        compose.onNodeWithText("Natureza").tapForRender()
        compose.onNodeWithText(appString(R.string.plan_save)).tapForRender()
        val opening = (asker as PlanAsker.Sheet).opening
        shown = page(listOf("Linguagens e Códigos", "Matemática e suas Tecnologias", "Ciências da Natureza", "Ciências Humanas"))
        edits = edits.copy(failed = setOf(PlanPart.Focus), sheetAnswers = mapOf(opening to null), sheetRefusals = setOf(opening))
        compose.waitForIdle()
        write(name, compose.onRoot().captureRender().asAndroidBitmap())
    }

    private fun capture(
        name: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
        paused: Boolean = false,
        failure: ResumeFailure? = null,
        examOver: Boolean = false,
        exam: PlanPageState? = null,
        placementTest: String? = null,
        structure: PathSyllabus? = null,
    ) {
        show(dark, moreContrast, paused, failure, examOver, exam, placementTest, structure)
        compose.waitForIdle()
        write(name, compose.onRoot().captureRender().asAndroidBitmap())
    }

    private fun show(
        dark: Boolean = false,
        moreContrast: Boolean = false,
        paused: Boolean = false,
        failure: ResumeFailure? = null,
        examOver: Boolean = false,
        exam: PlanPageState? = null,
        placementTest: String? = null,
        structure: PathSyllabus? = null,
    ) {
        val page =
            when {
                placementTest != null -> {
                    val summary =
                        if (placementTest ==
                            LANGUAGE_TEST_RESULT
                        ) {
                            learnerSummary(kind = "language", title = "Italian")
                        } else {
                            learnerSummary()
                        }
                    val changes =
                        if (placementTest == LEARN_TEST_RESULT) {
                            listOf(pathPlanChange().copy(kind = "testedOut", lessonsKnown = 6))
                        } else {
                            emptyList()
                        }
                    PlanPageState(
                        summary.goals.first(),
                        learnPlan().copy(placementTest = ApiJson.decodeFromString<PlanPlacementTest>(placementTest), changes = changes),
                        summary,
                    )
                }

                exam != null -> {
                    exam
                }

                paused -> {
                    page().let {
                        it.copy(
                            goal = it.goal.copy(status = LearnerSummaryGoal.Status.PAUSED),
                            plan = it.plan.copy(state = Plan.State.PAUSED),
                        )
                    }
                }

                examOver -> {
                    examPage(PAST)
                }

                else -> {
                    page()
                }
            }
        compose.setContent {
            val navigator = rememberAppNavigator()
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                Surface {
                    PlanContent(
                        page = page,
                        standing =
                            when {
                                placementTest == LANGUAGE_TEST_RESULT -> {
                                    Standing.Language(languageProgress(level = "B2+"), callStarter { error("The capture opens no call") })
                                }

                                page.isExam -> {
                                    Standing.Preparation(progress())
                                }

                                page.plan.state == Plan.State.FINISHED -> {
                                    Standing.Progress(progress(), done = 46, known = 0, total = 46)
                                }

                                else -> {
                                    page.plan.numbers.let { Standing.Progress(progress(), it.studied, it.known, it.total) }
                                }
                            },
                        structure = structure ?: examSyllabus().takeIf { page.isExam },
                        onExamDate = {},
                        links = PlanLinks(navigator, page),
                        resume = Resume.Plain,
                        isSaving = false,
                        onSetStatus = {},
                        focusTest =
                            page.plan.placementTest?.let { test ->
                                { PlanPlacementTestRow(test, page.goal.targetLanguage, onOpen = {}) }
                            },
                        resumeFailure = failure,
                        onAdjust = {},
                    )
                }
            }
        }
    }

    private fun page() = PlanPageState(learnerSummary().goals.first(), learnPlan(), learnerSummary())

    private fun write(
        name: String,
        bitmap: Bitmap,
    ) {
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
    }

    private companion object {
        /** The exam's confirmed day, its likely day, and a day already past. */
        const val DATED =
            """{"date":"2027-11-14","earlierNotice":false,"estimated":false,"namedMonth":false,"noSitting":null,"noticeDay":null,"over":false}"""
        const val ESTIMATED =
            """{"date":"2027-11-14","earlierNotice":false,"estimated":true,"namedMonth":false,"noSitting":null,"noticeDay":null,"over":false}"""
        const val PAST =
            """{"date":"2026-10-20","earlierNotice":false,"estimated":false,"namedMonth":false,"noSitting":null,"noticeDay":null,"over":true}"""
        const val UNKNOWN_DATE =
            """{"date":null,"earlierNotice":false,"estimated":false,"namedMonth":false,"noSitting":null,"noticeDay":null,"over":false}"""

        /** No date picked yet, with the notice's day to offer in one tap. */
        const val NOTICE_ONLY =
            """{"date":null,"earlierNotice":false,"estimated":false,"namedMonth":false,"noSitting":null,""" +
                """"noticeDay":{"date":"2027-11-07","estimated":false},"over":false}"""

        const val NEXT_LEVEL =
            """{"kind":"level","goalId":"$GOAL","level":"intermediate","startedGoalId":null,"title":"Python",""" +
                """"field":{"brandSlug":"zoonk","courseId":"$CHANGE_ID","courseSlug":"programming","title":"Programming"}}"""
        const val NEXT_AIM = """{"kind":"aim","goalId":"$GOAL","from":"B1","to":"B2"}"""
        const val NEXT_RELATED =
            """{"kind":"related","goalId":"$GOAL","courses":[{"brandSlug":"zoonk","courseId":"$CHANGE_ID","courseSlug":"data-science",""" +
                """"title":"Data science with Python"},{"brandSlug":"zoonk","courseId":"$CHANGE_ID","courseSlug":"web","title":"Web apps with Flask"}]}"""
        const val LEARN_TEST_START =
            """{"kind":"learn","state":"start","estimatedMinutes":85,"attempt":null,"result":null,
             "offer":{"estimatedMinutes":4,"questions":8}}"""

        const val LEARN_TEST_CONTINUE =
            """{"kind":"learn","state":"continue","estimatedMinutes":85,"result":null,"offer":null,
             "attempt":{"id":"0a1b2c3d-4e5f-4a6b-8c7d-8e9f0a1b2c3d","length":"quick","part":1,"partComplete":false,"estimatedMinutes":4,
              "answered":3,"chapter":null,"questions":8}}"""

        const val LEARN_TEST_RESULT =
            """{"kind":"learn","state":"result","estimatedMinutes":30,"attempt":null,"offer":null,
             "result":{"attemptId":"0a1b2c3d-4e5f-4a6b-8c7d-8e9f0a1b2c3d","finishedAt":"2026-11-18T14:00:00Z","lessonsSkipped":6,
              "chapter":null,"course":null,"nextLesson":null}}"""

        const val LANGUAGE_TEST_RESULT =
            """{"kind":"language","state":"result","estimatedMinutes":30,"attempt":null,"nextTestOutLevel":"B2",
             "result":{"attemptId":"0a1b2c3d-4e5f-4a6b-8c7d-8e9f0a1b2c3d","finishedAt":"2026-11-18T14:00:00Z","lessonsSkipped":12,
              "levelsSkipped":["A1"],"ranges":{"reading":{"low":"B1","high":"B2"},"listening":{"low":"A2","high":"B1"}}}}"""

        val WRITTEN_BEFORE =
            """{"objective":{"low":62,"high":68},"objectiveMax":100,"objectiveSource":"short","combined":null,"max":200,
            "parts":[{"name":"Written test","max":100,"minimum":{"unit":"points","value":50},"range":null,"standing":"unmeasured","scale":"points",
              "tasks":[{"key":"short","name":"30-line question","max":30,"range":null},{"key":"long","name":"60-line question","max":70,"range":null}]}]}"""

        /** What learners see today: no rubric has passed its check, so the written test is graded by level. */
        val WRITTEN_LEVELS =
            """{"objective":{"low":62,"high":68},"objectiveMax":100,"objectiveSource":"short","combined":null,"max":200,
            "parts":[{"name":"Written test","max":100,"minimum":{"unit":"points","value":50},"range":null,"standing":"unmeasured","scale":"levels",
              "tasks":[{"key":"short","name":"30-line question","max":30,"range":null},{"key":"long","name":"60-line question","max":70,"range":null}]}]}"""

        val WRITTEN_AFTER =
            """{"objective":{"low":62,"high":68},"objectiveMax":100,"objectiveSource":"full","combined":{"low":118,"high":131},"max":200,
            "parts":[{"name":"Written test","max":100,"minimum":{"unit":"points","value":50},"range":{"low":56,"high":63},"standing":"met",
              "tasks":[{"key":"short","name":"30-line question","max":30,"range":{"low":17,"high":19}},
               {"key":"long","name":"60-line question","max":70,"range":{"low":39,"high":44}}]}]}"""

        val WRITTEN_BELOW =
            """{"objective":{"low":62,"high":68},"objectiveMax":100,"objectiveSource":"full","combined":{"low":103,"high":115},"max":200,
            "parts":[{"name":"Written test","max":100,"minimum":{"unit":"points","value":50},"range":{"low":41,"high":47},"standing":"below",
              "tasks":[{"key":"short","name":"30-line question","max":30,"range":{"low":12,"high":14}},
               {"key":"long","name":"60-line question","max":70,"range":{"low":29,"high":33}}]}]}"""

        val WRITTEN_OVERLAPS =
            """{"objective":{"low":62,"high":68},"objectiveMax":100,"objectiveSource":"full","combined":{"low":109,"high":122},"max":200,
            "parts":[{"name":"Written test","max":100,"minimum":{"unit":"points","value":50},"range":{"low":47,"high":54},"standing":"overlaps",
              "tasks":[{"key":"short","name":"30-line question","max":30,"range":{"low":14,"high":16}},
               {"key":"long","name":"60-line question","max":70,"range":{"low":33,"high":38}}]}]}"""

        val WRITTEN_UNMEASURED =
            """{"objective":{"low":62,"high":68},"objectiveMax":100,"objectiveSource":"full","combined":{"low":118,"high":131},"max":200,
            "parts":[{"name":"Written test","max":100,"minimum":{"unit":"points","value":50},"range":{"low":56,"high":63},"standing":"unmeasured",
              "scale":"points","tasks":[{"key":"short","name":"30-line question","max":30,"range":{"low":17,"high":19}},
               {"key":"long","name":"60-line question","max":70,"range":{"low":39,"high":44}}]}]}"""

        const val LANGUAGE_CHOICE =
            """{"group":"Língua estrangeira","leftOut":{"examPoints":null,"examQuestions":180,"name":"Língua estrangeira","points":null,"questions":5},
             "options":[{"fixedPick":null,"name":"Inglês","shortName":null},{"fixedPick":null,"name":"Espanhol","shortName":null}],"subjects":[],"take":1,"required":false}"""

        const val MODULES_CHOICE =
            """{"group":"Módulos","leftOut":{"examPoints":null,"examQuestions":null,"name":"Módulos","points":null,"questions":48},
             "options":[{"fixedPick":null,"name":"Biología","shortName":null},{"fixedPick":null,"name":"Química","shortName":null},{"fixedPick":null,"name":"Derecho","shortName":null},
              {"fixedPick":["Premedicina"],"name":"Premedicina","shortName":null}],"subjects":["Biología"],"take":2,"required":false}"""

        val EDITOR_CHOICES =
            """
            "examChoices":[$LANGUAGE_CHOICE,$MODULES_CHOICE],
            "bases":{"daysLeft":12,"knownCount":1,"items":[
             {"area":"Matemática","choice":"essential","choices":["deep","essential","quick","skip"],
              "minutes":{"deep":120,"essential":40,"quick":10},"lessons":{"deep":12,"essential":4,"quick":1},"name":"Frações","neededFor":["Probabilidade"],
              "skillId":"6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b01","studied":false},
             {"area":"Matemática","choice":"essential","choices":["deep","essential","quick","skip"],
              "minutes":{"deep":90,"essential":30,"quick":10},"lessons":{"deep":9,"essential":3,"quick":1},"name":"Razão e proporção","neededFor":[],
              "skillId":"6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b02","studied":false},
             {"area":"Linguagens","choice":"essential","choices":["deep"],
              "minutes":{"deep":60,"essential":20,"quick":10},"lessons":{"deep":6,"essential":2,"quick":1},"name":"Classes de palavras","neededFor":[],
              "skillId":"6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b03","studied":true}]},
            "tools":[{"choice":null,"essential":true,"later":false,"name":"Spreadsheet (Google Sheets or Excel)","system":null},
             {"choice":"have","essential":false,"later":false,"name":"Scientific calculator","system":null},
             {"choice":null,"essential":false,"later":true,"name":"Python","system":null}]
            """.trimIndent()
    }
}

/** The learn plan's phases and chapters named as an ENEM plan's, so an exam's renders read as that exam. */
private val ENEM_NAMES =
    mapOf(
        "Python basics" to "Mathematics",
        "Variables and types" to "Functions",
        "Data structures" to "Natural sciences",
        "Lists" to "Cells",
        "Dictionaries" to "Genetics",
        "Sets and tuples" to "Ecology",
        "Stacks and queues" to "Evolution",
        "Trees" to "Human body",
        "Web apps" to "Languages",
        "Flask" to "Reading and interpretation",
        "Projects" to "Humanities",
    )

private fun PathPhase.asEnem() =
    copy(name = ENEM_NAMES[name] ?: name, chapters = chapters.map { it.copy(title = ENEM_NAMES[it.title] ?: it.title) })
