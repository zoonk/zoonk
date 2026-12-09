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
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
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
import com.zoonk.android.feature.goalcontent.modulesWithTopicsLeftOut
import com.zoonk.android.feature.language.languageProgress
import com.zoonk.android.feature.onboarding.DAILY_TIMES
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ExamChoice
import com.zoonk.api.models.ExamChoiceLeftOut
import com.zoonk.api.models.ExamChoiceOptionsInner
import com.zoonk.api.models.ExamDocument
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.PlanAreasInner
import com.zoonk.api.models.PlanBase
import com.zoonk.api.models.PlanCertificates
import com.zoonk.api.models.PlanChangePreview
import com.zoonk.api.models.PlanExtraOffer
import com.zoonk.api.models.PlanPhase
import com.zoonk.api.models.PlanPhaseCheckpoint
import com.zoonk.api.models.PlanPlacementTest
import com.zoonk.api.models.PlanSuggestedTime
import com.zoonk.api.models.SkillOutline
import com.zoonk.api.models.SkillOutlineChapter
import com.zoonk.api.models.Syllabus
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.datetime.LocalDate
import kotlinx.datetime.toKotlinLocalDate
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
        val change = planChange(status = "undone").copy(kind = "testedOut", lessonsSkipped = 1)
        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                Surface {
                    TestedOutChangeCard(change, GoalDateKind.Goal, undone = false, saving = false, failed = false, onUndo = {})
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
    @Config(qualifiers = "w852dp-h1600dp-xhdpi")
    fun openBook() {
        show()
        compose.unfoldBook(folds)
        compose.waitForIdle()
        write("plan-open-book", compose.onRoot().captureRender().asAndroidBitmap())
    }

    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun examPhone() = capture("plan-exam-phone", exam = examPage(dated = true))

    @Test
    @Config(qualifiers = "w411dp-h3200dp-xhdpi")
    fun examPhoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("plan-exam-phone-font200", exam = examPage(dated = true))
    }

    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun examBelowItsSuggestionPhone() =
        capture(
            "plan-card-page-exam-below-suggestion",
            exam =
                examPage(dated = true).let {
                    it.copy(plan = it.plan.copy(suggestedTime = PlanSuggestedTime(PlanSuggestedTime.Kind.EVERYTHING, 110)))
                },
        )

    @Test
    @Config(qualifiers = "w411dp-h1900dp-night-xxhdpi")
    fun examBelowItsSuggestionPhoneDark() = capture("plan-exam-suggestion-line-dark", dark = true, exam = examBelowSuggestion())

    @Test
    @Config(qualifiers = "w411dp-h3200dp-xhdpi")
    fun examBelowItsSuggestionPhoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("plan-exam-suggestion-line-font200", exam = examBelowSuggestion())
    }

    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun examBelowItsSuggestionSheetPhone() {
        show(exam = examBelowSuggestion())
        compose.waitForIdle()
        compose.onNodeWithText(appString(R.string.plan_see)).tapForRender()
        compose.waitForIdle()
        write(
            "plan-exam-suggestion-sheet",
            compose
                .onAllNodes(isRoot())
                .onLast()
                .captureRender()
                .asAndroidBitmap(),
        )
    }

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun examBelowItsSuggestionExpanded() = capture("plan-exam-suggestion-panel", exam = examBelowSuggestion())

    private fun examBelowSuggestion() =
        examPage(dated = true).let {
            it.copy(plan = it.plan.copy(suggestedTime = PlanSuggestedTime(PlanSuggestedTime.Kind.EVERYTHING, 130)))
        }

    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun examWithASubjectTakenOutPhone() =
        capture(
            "plan-exam-subject-taken-out-phone",
            exam =
                examPage(dated = true).let {
                    val takenOut = area("Spanish").replace("\"skipped\":false", "\"skipped\":true")
                    val areas = ApiJson.decodeFromString<List<PlanAreasInner>>("[${area("Natural sciences")},$takenOut]")
                    it.copy(plan = it.plan.copy(areas = areas, suggestedTime = PlanSuggestedTime(PlanSuggestedTime.Kind.EVERYTHING, 110)))
                },
            structure = examSyllabus(),
        )

    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun examWithoutADatePhone() = capture("plan-exam-no-date-phone", exam = examPage(dated = false))

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun examExpanded() = capture("plan-exam-expanded", exam = examPage(dated = true))

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun examChoiceOneTablet() = captureExamChoice("exam-choice-one", "ENEM", "Foreign language", listOf("English", "Spanish"), take = 1)

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun examChoiceTwoTablet() =
        captureExamChoice("exam-choice-two", "EXANI-II", "Subject modules", listOf("Biology", "Chemistry", "Law", "Premedicine"), take = 2)

    private fun captureExamChoice(
        scenario: String,
        title: String,
        group: String,
        options: List<String>,
        take: Long,
    ) {
        val page = examPage(dated = true, title = title)
        val choice =
            ExamChoice(
                group = group,
                leftOut = ExamChoiceLeftOut(examPoints = null, examQuestions = null, name = group, points = null, questions = 24 * take),
                options = options.map { ExamChoiceOptionsInner(name = it, shortName = null) },
                required = false,
                subjects = emptyList(),
                take = take,
            )
        show(exam = page.copy(plan = page.plan.copy(examChoices = listOf(choice))))
        write("plan-$scenario-tablet", compose.onRoot().captureRender(scenario = scenario).asAndroidBitmap())
    }

    @Test
    @Config(qualifiers = "w411dp-h3000dp-xxhdpi")
    fun examStrategyOfferPhone() = capture("plan-exam-strategy-offer-phone", exam = strategyOfferPage(), structure = examSyllabus())

    @Test
    @Config(qualifiers = "w411dp-h3000dp-night-xxhdpi")
    fun examStrategyOfferPhoneDarkMoreContrast() =
        capture(
            "plan-exam-strategy-offer-phone-dark-more-contrast",
            dark = true,
            moreContrast = true,
            exam = strategyOfferPage(),
            structure = examSyllabus(),
        )

    @Test
    @Config(qualifiers = "w411dp-h5000dp-xhdpi")
    fun examStrategyOfferPhoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("plan-exam-strategy-offer-phone-font200", exam = strategyOfferPage(), structure = examSyllabus())
    }

    @Test
    @Config(qualifiers = "w411dp-h3000dp-xxhdpi")
    fun examWithStrategyPhone() =
        capture("plan-exam-with-strategy-phone", exam = examPage(dated = true), structure = examSyllabus(strategy = true))

    @Test
    @Config(qualifiers = "w700dp-h2400dp-xhdpi")
    fun examWithStrategyMedium() =
        capture("plan-exam-with-strategy-medium", exam = examPage(dated = true), structure = examSyllabus(strategy = true))

    /** Ana's ENEM with time to spare: the plan offers the exam strategy the notice doesn't list. */
    private fun strategyOfferPage(): PlanPageState {
        val page = examPage(dated = true)
        val offer =
            ApiJson.decodeFromString<PlanExtraOffer>(
                """{"canApply":true,"fits":true,"lessons":15,"operations":[{"kind":"setExtras","skillIds":["strategy-time"]}],""" +
                    """"effect":{"lessonsAdded":15,"lessonsRemoved":0,"topicsAdded":[]}}""",
            )
        return page.copy(plan = page.plan.copy(extraOffer = offer, hasNotice = true, examDocument = ExamDocument.NOTICE))
    }

    /** Ana's ENEM: four phases to the exam, then After the exam; without a date, the plan's estimate ends it. */
    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun expandedWithoutAnEndDate() = capture("plan-no-end-date-expanded", exam = undatedPage())

    @Test
    @Config(qualifiers = "w700dp-h1600dp-xhdpi")
    fun mediumWithoutAnEndDate() = capture("plan-no-end-date-medium", exam = undatedPage())

    /** A goal with no date of its own: the plan only estimates when it finishes. */
    private fun undatedPage(): PlanPageState {
        val plan =
            learnPlan().let {
                it.copy(
                    schedule = it.schedule.copy(targetDate = null),
                    estimate = it.estimate.copy(endDate = kotlinx.datetime.LocalDate(2027, 1, 20)),
                )
            }
        return PlanPageState(learnerSummary().goals.first(), plan, learnerSummary())
    }

    private fun examPage(
        dated: Boolean,
        title: String = "ENEM",
    ): PlanPageState {
        val summary = learnerSummary(kind = "exam", title = title)
        val base = learnPlan().let { plan -> plan.copy(phases = plan.phases.map { it.asEnem() }) }
        val after =
            base.phases.last().copy(
                index = 4,
                name = "After the exam",
                kind = PlanPhase.Kind.AFTER_EXAM,
                startDate = kotlinx.datetime.LocalDate(2027, 2, 1),
                endDate = kotlinx.datetime.LocalDate(2027, 3, 15),
            )
        val plan =
            base.copy(
                phases = base.phases + after,
                schedule = base.schedule.copy(targetDate = base.schedule.targetDate.takeIf { dated }, fullCourse = true),
                estimate = base.estimate.copy(endDate = kotlinx.datetime.LocalDate(2027, 2, 6)),
            )
        return PlanPageState(summary.goals.first(), plan, summary)
    }

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-night-xhdpi")
    fun expandedDark() = capture("plan-expanded-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h900dp-xxhdpi")
    fun phonePaused() = capture("plan-paused-phone", paused = true)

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
        val timeLeft = page.copy(plan = plan("\"status\":{\"kind\":\"needsAdjusting\",\"options\":[\"addTime\"]},\"fitOffer\":null"))
        val exam = examPage(dated = true)
        val examLessonsDone =
            exam.copy(
                plan =
                    exam.plan.copy(
                        phases =
                            exam.plan.phases.map {
                                if (it.state == PlanPhase.State.CURRENT) it.copy(lessonsDone = it.lessonsTotal) else it
                            },
                    ),
            )
        val examTricksterToday =
            examLessonsDone.copy(
                plan =
                    examLessonsDone.plan.copy(
                        phases =
                            examLessonsDone.plan.phases.map {
                                if (it.state == PlanPhase.State.CURRENT) {
                                    it.copy(
                                        mocks =
                                            it.mocks.copy(
                                                count = 1,
                                                nextDate = examLessonsDone.today.plusDays(23).toKotlinLocalDate(),
                                            ),
                                        checkpoint =
                                            it.checkpoint?.copy(
                                                date = examLessonsDone.today.toKotlinLocalDate(),
                                                state = PlanPhaseCheckpoint.State.UPCOMING,
                                                `when` = PlanPhaseCheckpoint.`When`.NEXT_SESSION,
                                            ),
                                    )
                                } else {
                                    it
                                }
                            },
                    ),
            )
        val sheets: Map<String, @Composable ColumnScope.(PlanLinks) -> Unit> =
            mapOf(
                "plan-sheet-pace" to { links -> PaceDetails(page, requireNotNull(page.plan.status?.pace), links, onAdjust = {}) },
                "plan-sheet-pace-time-left" to
                    { links -> PaceDetails(timeLeft, requireNotNull(timeLeft.plan.status?.pace), links, onAdjust = {}) },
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
                "plan-sheet-phase-details" to { links -> PhaseDetails(page, page.plan.phases[1], links) },
                "plan-sheet-exam-path" to { links -> ExamPath(exam, links) },
                "plan-sheet-exam-path-lessons-done" to { links -> ExamPath(examLessonsDone, links) },
                "plan-sheet-exam-path-trickster-today" to { links -> ExamPath(examTricksterToday, links) },
                "plan-change-diff" to
                    { _ ->
                        PlanEffectDiff(planChange(effect = effect(""""lessonsRemoved":3""")).effect)
                        PlanEffectDiff(
                            planChange(
                                effect =
                                    effect(
                                        """"lessonsAdded":2,"endDateBefore":"2028-01-10","endDateAfter":"2028-03-20",""" +
                                            """"endPrecisionBefore":"month","endPrecisionAfter":"month"""",
                                    ),
                            ).effect,
                        )
                    },
            )
        // The titles the Plan's number sheets draw over these contents.
        val sheetTitles: Map<String, @Composable () -> String> =
            mapOf(
                "plan-sheet-pace" to { stringResource(R.string.plan_your_pace) },
                "plan-sheet-exam-path" to { stringResource(R.string.plan_your_path) },
                "plan-sheet-exam-path-lessons-done" to { stringResource(R.string.plan_your_path) },
                "plan-sheet-pace-time-left" to { stringResource(R.string.plan_your_pace) },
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
        shown = "plan-change-diff"
        compose.waitForIdle()
        compose.onNodeWithText(appString(R.string.plan_effect_see_all)).tapForRender()
        compose.waitForIdle()
        write("plan-change-diff-open", compose.onRoot().captureRender().asAndroidBitmap())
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
        return progress.copy(preparation = progress.preparation?.copy(writtenProjection = written))
    }

    /** A far topic's sheet in each state, driven through its view model as the sheet is. */
    @Test
    @Config(qualifiers = "w411dp-h900dp-xxhdpi")
    fun farTopic() = captureFarTopic("")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun farTopicTablet() = captureFarTopic("-tablet")

    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun farTopicAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureFarTopic("-font200")
    }

    private fun captureFarTopic(suffix: String) {
        val api = FakePlanApi()
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val store = PlanStore(api, AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)))
        val topics = FarTopicViewModel(store, UUID.fromString(GOAL))
        val flask = FarTopic(UUID.fromString(FAR_SKILL), "Flask", lessons = 6, nextDate = LocalDate(2026, 12, 21))
        val available = { SkillOutline(emptyList(), SkillOutline.Status.AVAILABLE) }
        compose.setContent {
            val navigator = rememberAppNavigator()
            val open by topics.sheet.collectAsStateWithLifecycle()
            ZoonkTheme {
                Surface(color = MaterialTheme.colorScheme.surfaceContainerLow) {
                    open?.let { FarTopicContent(it, topics, navigator, onChapter = {}, modifier = Modifier.padding(24.dp)) }
                }
            }
        }

        fun shot(
            name: String,
            setUp: () -> Unit,
        ) {
            compose.runOnIdle {
                topics.close()
                setUp()
            }
            compose.waitForIdle()
            write("far-topic-$name$suffix", compose.onRoot().captureRender().asAndroidBitmap())
        }

        shot("available") { topics.open(flask) }
        shot("writing") {
            api.outline = { SkillOutline(emptyList(), SkillOutline.Status.WRITING) }
            topics.open(flask)
        }
        shot("ready") {
            api.outline = {
                SkillOutline(
                    listOf(
                        SkillOutlineChapter(UUID.fromString(CHAPTER_NEXT), "Routes, views and the request cycle in a small Flask app"),
                        SkillOutlineChapter(UUID.fromString(CHAPTER_LATER), "Templates"),
                    ),
                    SkillOutline.Status.READY,
                )
            }
            topics.open(flask)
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
            topics.open(flask)
            topics.request()
        }
        shot("unreachable") {
            api.outline = { throw ApiException(ApiError.Network) }
            topics.open(flask)
        }
        shot("nothing-left") {
            api.outline = available
            api.writeOutline = { throw ApiException(ApiError.Unavailable, status = 422) }
            topics.open(flask)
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
    fun coverage() = captureCoverage("phone")

    @Test
    @Config(qualifiers = "w411dp-h1500dp-night-xxhdpi")
    fun coverageDark() = captureCoverage("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h1500dp-night-xxhdpi")
    fun coverageDarkMoreContrast() = captureCoverage("phone-dark-more-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h2600dp-xhdpi")
    fun coverageAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureCoverage("phone-font200")
    }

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

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun atSuggestion() = captureAtSuggestion("phone")

    @Test
    @Config(qualifiers = "w411dp-h1500dp-night-xxhdpi")
    fun atSuggestionDark() = captureAtSuggestion("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h1500dp-night-xxhdpi")
    fun atSuggestionDarkMoreContrast() = captureAtSuggestion("phone-dark-more-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h2600dp-xhdpi")
    fun atSuggestionAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureAtSuggestion("phone-font200")
    }

    private fun captureAtSuggestion(
        suffix: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
    ) = capture("plan-card-at-suggestion-$suffix", dark, moreContrast, exam = examPage(dated = true))

    /** Each item as a line, then as the panel it is beside the page, which is also what its sheet shows. */
    private fun captureSlot(
        suffix: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
    ) {
        val learn = learnerSummary()
        val exam = learnerSummary(kind = "exam", title = "ENEM")
        val goalAreas = "[${area("Mathematics")},${area("Natural sciences")}]"
        val goalPlan = coveragePlan(areas = goalAreas)
        val goalCard = coveragePlan(areas = goalAreas, suggested = SUGGESTED_EVERYTHING)
        val goalCapped = coveragePlan(areas = goalAreas, suggested = SUGGESTED_FOCUS)
        val examCard = coveragePlan(kind = "exam", suggested = SUGGESTED_EVERYTHING)
        val examCapped = coveragePlan(kind = "exam", suggested = SUGGESTED_FOCUS)
        val fitPlan =
            plan(
                """"fitOffer":{"canApply":true,"fits":false,"operations":[{"kind":"fitLessons"}],"effect":{"lessonsAdded":6,""" +
                    """"lessonsRemoved":0,"topicsAdded":[{"area":"Web apps","topics":["Flask","Django","FastAPI"]}]}}""",
            )
        val pagedPlan = fitPlan.copy(status = learnPlan().status)
        val laterFitPlan = fitPlan.copy(fitOffer = fitPlan.fitOffer?.copy(canApply = false))
        val fitOperations = laterFitPlan.fitOffer!!.operations.map { it.op }
        val pastDate = pastDatePlan()
        val timeLeft = plan("\"status\":{\"kind\":\"needsAdjusting\",\"options\":[\"addTime\"]},\"fitOffer\":null")
        val oneLanguage = plan(""""examChoices":[$LANGUAGE_CHOICE]""")
        val twoModules = plan(""""examChoices":[${MODULES_CHOICE.replace(""""subjects":["Biología"]""", """"subjects":[]""")}]""")
        val goalRevision = planAdviceRevision(goalCard)
        val dateFound = TimeToCoverState.Answered(goalRevision, timeToCover(recommended = 105, fittingDate = "2027-04-18"))
        val noDate = TimeToCoverState.Answered(goalRevision, timeToCover(recommended = 105))
        val askedDate = { SlotState(intent = CoverageIntent.Date) }
        val suggestedTime = listOf<PlanOp>(PlanOp.DailyMinutes(105))
        // More time adds many lessons while the weekly mock it funds takes a few study days.
        val moreAndFewer = """"lessonsAdded":102,"lessonsRemoved":12"""
        val moved = listOf<PlanOp>(PlanOp.TargetDate(java.time.LocalDate.parse("2027-04-18")))
        val change = planChange(operations = """[{"kind":"setDailyMinutes","minutes":105}]""", effect = effect(""""lessonsAdded":14"""))
        val course = java.util.UUID.fromString(CHANGE_ID)
        val next =
            com.zoonk.api.models.StudyNext(
                nextLevel =
                    com.zoonk.api.models.StudyNextNextLevel(
                        0,
                        course,
                        com.zoonk.api.models.StudyNextNextLevel.Level.INTERMEDIATE,
                        "Python",
                    ),
                related =
                    listOf(
                        com.zoonk.api.models
                            .StudyNextRelatedInner("zoonk", course, "data-science", "Data science with Python"),
                        com.zoonk.api.models
                            .StudyNextRelatedInner("zoonk", course, "web", "Web apps with Flask"),
                    ),
            )

        fun certificates(json: String) = ApiJson.decodeFromString<PlanCertificates>(json)
        val unclaimed = certificates("""{"earned":[],"unclaimed":[{"courseLevel":null}]}""")
        val levelUnclaimed = certificates("""{"earned":[],"unclaimed":[{"courseLevel":"beginner"}]}""")
        val oneEarned = certificates("""{"earned":[{"code":"K7QF2M9XHD4P","courseLevel":null,"locked":false}],"unclaimed":[]}""")
        val severalLocked =
            certificates(
                """{"earned":[{"code":"K7QF2M9XHD4P","courseLevel":"overview","locked":true},""" +
                    """{"code":"M3Q8R2T7V9WX","courseLevel":"beginner","locked":true}],"unclaimed":[]}""",
            )

        fun ready(
            operations: List<PlanOp>,
            plan: com.zoonk.api.models.Plan,
            fields: String = """"lessonsAdded":14,"endDateBefore":"2027-01-31","endDateAfter":"2027-04-18"""",
        ) = PlanPreviewState.Loading(operations, plan).let {
            it.resolve(
                it,
                PlanChangePreview(
                    finishDate = null,
                    effect = ApiJson.decodeFromString(effect(fields)),
                    feasibility = null,
                    ready = true,
                    unchanged = false,
                ),
            )
        }

        class Shot(
            val plan: com.zoonk.api.models.Plan,
            val summary: com.zoonk.api.models.LearnerSummary = learn,
            val edits: PlanEdits = PlanEdits(),
            val host: SlotHost = SlotHost(),
            val state: () -> SlotState = { SlotState() },
        )
        val shots =
            mapOf(
                "plan-card-exam-fitting" to Shot(examCard, summary = exam),
                "plan-card-exam-capped" to Shot(examCapped, summary = exam),
                "plan-card-goal-fitting" to Shot(goalCard),
                "plan-card-goal-capped" to Shot(goalCapped),
                "plan-card-exam-capped-focus-test" to Shot(examCapped.withFocusTest(NOT_STARTED), summary = exam),
                "plan-card-exam-checking" to
                    Shot(examCard, summary = exam, host = SlotHost(preview = PlanPreviewState.Loading(suggestedTime, examCard))),
                "plan-card-exam-preview" to
                    Shot(examCard, summary = exam, host = SlotHost(preview = ready(suggestedTime, examCard, moreAndFewer))),
                "plan-card-goal-move-date-checking" to
                    Shot(goalCard, edits = PlanEdits(timeToCover = TimeToCoverState.Pending(goalRevision)), state = askedDate),
                "plan-card-goal-move-date-preview" to
                    Shot(
                        goalCard,
                        edits = PlanEdits(timeToCover = dateFound),
                        host = SlotHost(preview = ready(moved, goalCard)),
                        state = askedDate,
                    ),
                "plan-card-goal-move-date-no-date" to Shot(goalCard, edits = PlanEdits(timeToCover = noDate), state = askedDate),
                "plan-card-goal-move-date-failed" to
                    Shot(goalCard, edits = PlanEdits(timeToCover = TimeToCoverState.Failed(goalRevision)), state = askedDate),
                "plan-card-applied" to
                    Shot(goalPlan, edits = PlanEdits(changes = mapOf(change.id to EditorChange(change))), state = {
                        SlotState().apply { result = SlotResult(SlotItem.Coverage, change) }
                    }),
                "plan-card-undo-failed" to
                    Shot(goalPlan, edits = PlanEdits(changes = mapOf(change.id to EditorChange(change, undoFailed = true))), state = {
                        SlotState().apply { result = SlotResult(SlotItem.Coverage, change) }
                    }),
                "plan-slot-fit" to Shot(fitPlan),
                "plan-slot-fit-checking" to
                    Shot(laterFitPlan, host = SlotHost(preview = PlanPreviewState.Loading(fitOperations, laterFitPlan))),
                "plan-slot-fit-adding" to Shot(laterFitPlan, edits = PlanEdits(pending = setOf(PlanPart.Suggestion))),
                "plan-slot-fit-repriced" to Shot(laterFitPlan, host = SlotHost(preview = ready(fitOperations, laterFitPlan))),
                "plan-slot-fit-check-failed" to
                    Shot(laterFitPlan, host = SlotHost(preview = PlanPreviewState.Failed(fitOperations, laterFitPlan))),
                "plan-slot-paged" to Shot(pagedPlan, state = { SlotState(position = 1) }),
                "plan-slot-paged-applied" to
                    Shot(pagedPlan, edits = PlanEdits(changes = mapOf(change.id to EditorChange(change))), state = {
                        SlotState(position = 1).apply { result = SlotResult(SlotItem.FitLessons(pagedPlan.fitOffer!!), change) }
                    }),
                "plan-slot-exam-choice" to Shot(oneLanguage, summary = exam),
                "plan-slot-exam-modules" to Shot(twoModules, summary = exam),
                "plan-slot-exam-modules-saving" to
                    Shot(twoModules, summary = exam, edits = PlanEdits(pending = setOf(PlanPart.ExamChoices))),
                "plan-slot-time-left" to Shot(timeLeft),
                "plan-slot-past-date" to Shot(pastDate),
                "plan-slot-past-date-exam" to Shot(pastDate, summary = exam),
                "plan-slot-past-date-preview" to Shot(pastDate, host = SlotHost(preview = ready(moved, pastDate))),
                "plan-slot-past-date-no-date" to Shot(pastDate, state = { SlotState().apply { dateSearch = DateSearch.NoDate } }),
                "plan-slot-finished" to Shot(plan(), host = SlotHost(next = next)),
                "plan-slot-finished-starting" to Shot(plan(), host = SlotHost(next = next, nextLevel = NextLevelStart.Starting)),
                "plan-slot-finished-certificate" to Shot(plan(), host = SlotHost(next = next, certificates = oneEarned)),
                "plan-slot-finished-certificates-locked" to Shot(plan(), host = SlotHost(next = next, certificates = severalLocked)),
                "plan-slot-finished-claim-failed" to
                    Shot(plan(), host = SlotHost(next = next, certificates = unclaimed, claimFailed = true)),
                "plan-slot-finished-start-failed" to
                    Shot(plan(), host = SlotHost(next = next, certificates = unclaimed, nextLevel = NextLevelStart.Failed)),
                "plan-slot-course-complete" to Shot(plan(), summary = exam, host = SlotHost(certificates = unclaimed)),
                "plan-slot-level-complete" to Shot(plan(), host = SlotHost(certificates = levelUnclaimed)),
                "plan-slot-course-complete-failed" to
                    Shot(plan(), summary = exam, host = SlotHost(certificates = unclaimed, claimFailed = true)),
            )
        var shown by mutableStateOf(shots.keys.first())
        compose.setContent {
            val navigator = rememberAppNavigator()
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                Surface {
                    val shot = shots.getValue(shown)
                    val page = PlanPageState(shot.summary.goals.first(), shot.plan, shot.summary)
                    androidx.compose.runtime.key(shown) {
                        val state = androidx.compose.runtime.remember { shot.state() }
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
                            SuggestionLayout.entries.forEach { layout ->
                                PlanSuggestionSlot(
                                    page,
                                    shot.edits,
                                    PlanLinks(navigator, page),
                                    onAdjust = {},
                                    layout = layout,
                                    host = shot.host,
                                    state = state,
                                )
                            }
                        }
                    }
                }
            }
        }
        shots.keys.forEach { name ->
            shown = name
            compose.waitForIdle()
            write("$name-$suffix", compose.onRoot().captureRender().asAndroidBitmap())
        }
    }

    /** The coverage block and the sheets it opens; sheets are drawn inline, as Robolectric copies only the activity's window. */
    private fun captureCoverage(
        suffix: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
    ) {
        val learn = learnerSummary()
        val exam = learnerSummary(kind = "exam", title = "ENEM")
        val areas = "[${area(
            "Mathematics",
            focused = true,
        )},${area("Natural sciences")},${area("Languages")},${area("English", partOf = "Languages")}]"
        val goalPlan = coveragePlan(areas = areas)
        val goal = PlanPageState(learn.goals.first(), goalPlan, learn)
        val examPlan = coveragePlan(kind = "exam", fullCourse = true)
        val examPage = PlanPageState(exam.goals.first(), examPlan, exam)
        val examAreas = "[${area("Administrative law")},${area("Constitutional law")},${area("Portuguese")},${area("Logical reasoning")}]"
        val examFocusPage = PlanPageState(exam.goals.first(), coveragePlan(kind = "exam", areas = examAreas).withFocusTest(CHECKED), exam)
        val found = TimeToCoverState.Answered(planAdviceRevision(goalPlan), timeToCover(recommended = 75, fittingDate = "2027-04-18"))
        val language = learnerSummary(kind = "language", title = "Spanish")
        val writingOff =
            plan(
                """"steering":{"difficultyBias":"standard","lessonsStudied":0,"practiceBias":"balanced","skippedActivities":["writing"]}""",
            )
        val activities = PlanPageState(language.goals.first(), writingOff, language)
        val modulesFull = plan(EDITOR_CHOICES.replace(""""subjects":["Biología"]""", """"subjects":["Biología","Química"]"""))
        val examChoices = PlanPageState(exam.goals.first(), modulesFull, exam)
        val writingBack = mapOf(PlanPart.Activities to listOf<PlanOp>(PlanOp.RestoreActivities(listOf("writing"))))
        val modulesSaving = mapOf(PlanPart.ExamChoices to listOf<PlanOp>(PlanOp.ExamChoice("Módulos", listOf("Biología", "Química"))))

        fun preview(
            operations: List<PlanOp>,
            end: String,
            added: Long,
        ) = PlanPreviewState.Loading(operations, goalPlan).let {
            it.resolve(
                it,
                com.zoonk.api.models.PlanChangePreview(
                    finishDate = null,
                    effect =
                        com.zoonk.api.models.PlanEffect(
                            endDateAfter = kotlinx.datetime.LocalDate.parse(end),
                            endDateBefore = kotlinx.datetime.LocalDate.parse("2027-01-31"),
                            lessonsAdded = added,
                            lessonsRemoved = 0,
                        ),
                    feasibility = null,
                    ready = true,
                    unchanged = false,
                ),
            )
        }
        val fasterTime = preview(listOf(PlanOp.DailyMinutes(75)), "2027-01-20", 14)
        val everything = preview(listOf(PlanOp.TargetDate(null)), "2028-03-10", 40)
        val parts: Map<String, @Composable ColumnScope.() -> Unit> =
            mapOf(
                "plan-coverage-found" to { PlanScheduleSection(goal.editorState(), PlanEdits(timeToCover = found), EditorDrafts()) },
                "plan-coverage-ask" to { PlanScheduleSection(goal.editorState(), PlanEdits(), EditorDrafts()) },
                "plan-coverage-working-out" to
                    { PlanScheduleSection(goal.editorState(), PlanEdits(pending = setOf(PlanPart.Schedule)), EditorDrafts()) },
                "plan-coverage-exam" to { PlanScheduleSection(examPage.editorState(), PlanEdits(), EditorDrafts()) },
                "plan-sheet-focus" to { ChooseFocusBody(goal.editorState(), PlanEdits(), onFocusTest = {}, onDone = {}) },
                "plan-sheet-focus-saving" to {
                    ChooseFocusBody(goal.editorState(), PlanEdits(pending = setOf(PlanPart.Focus)), onFocusTest = {}, onDone = {})
                },
                "plan-exam-choices" to { PlanExamChoices(examChoices.editorState(), PlanEdits()) },
                "plan-exam-choices-saving" to {
                    PlanExamChoices(examChoices.editorState(), PlanEdits(pending = setOf(PlanPart.ExamChoices), asked = modulesSaving))
                },
                "plan-activities" to { PlanActivities(activities.editorState(), PlanEdits()) },
                "plan-activities-saving" to {
                    PlanActivities(activities.editorState(), PlanEdits(pending = setOf(PlanPart.Activities), asked = writingBack))
                },
                "plan-sheet-study-everything" to
                    { StudyEverythingBody(goal.editorState(), PlanEdits(), everything, onPreview = {}, onDone = {}) },
                "plan-sheet-study-everything-checking" to {
                    StudyEverythingBody(
                        goal.editorState(),
                        PlanEdits(),
                        PlanPreviewState.Loading(listOf(PlanOp.TargetDate(null)), goalPlan),
                        onPreview = {},
                        onDone = {},
                    )
                },
                "plan-sheet-focus-applied" to {
                    PlanChangeApplied(
                        page = goal.editorState(),
                        title = "Where to focus",
                        description = "The subjects you pick come first and get more depth.",
                        latest =
                            EditorChange(
                                planChange(operations = """[{"kind":"focusAreas","areas":["Mathematics"]}]""", effect = effect()),
                            ),
                        icon = com.zoonk.android.R.drawable.ic_my_location,
                        onUndo = {},
                        onDone = {},
                    )
                },
                "plan-preview-result" to {
                    PlanPreviewResult(fasterTime, onApply = {}, onRetry = {}, onDismiss = {})
                },
                "plan-focus-test-row-not-started" to { PlanFocusTestRow(focusTest(NOT_STARTED), onOpen = {}) },
                "plan-focus-test-row-continue" to { PlanFocusTestRow(focusTest(SITTING), onOpen = {}) },
                "plan-focus-test-row-result" to { PlanFocusTestRow(focusTest(CHECKED), onOpen = {}) },
                "plan-focus-test-row-paused" to { PlanFocusTestRow(focusTest(PAUSED), onOpen = {}) },
                "plan-sheet-focus-test" to { ChooseFocusBody(examFocusPage.editorState(), PlanEdits(), onFocusTest = {}, onDone = {}) },
            )
        var shown by mutableStateOf(parts.keys.first())
        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                Surface(color = MaterialTheme.colorScheme.surfaceContainerLow) {
                    val part = parts.getValue(shown)
                    if (shown.startsWith("plan-sheet")) {
                        Column(Modifier.padding(top = 24.dp)) { part() }
                    } else {
                        Column(Modifier.padding(24.dp), verticalArrangement = Arrangement.spacedBy(28.dp)) { part() }
                    }
                }
            }
        }
        parts.keys.forEach { name ->
            shown = name
            compose.waitForIdle()
            write("$name-$suffix", compose.onRoot().captureRender().asAndroidBitmap())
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
                "schedule":{"dailyMinutes":45,"dailyTimes":[15,30,45],"fullCourse":false,"lightWeeks":[],"studyDays":6,"targetDate":"2027-11-07",
                 "targetDateEarlierNotice":false,"targetDateEstimated":false,"targetDateNamedMonth":false,"noticeDay":{"date":"2027-11-14","estimated":false},
                 "shape":{"canDiffer":true,"weekdayDays":[1,2,3,4,5],"weekdays":45,"weekend":90,"weekendDays":[6]},"weekdayMinutes":[0,45,45,45,45,45,90]},
                "steering":{"difficultyBias":"harder","lessonsStudied":12,"practiceBias":"balanced","skippedActivities":[]},
                "writtenPractice":{"cadence":"weekly","finalWeeksFrom":"2027-09-01","parts":["the essay"]},
                $EDITOR_CHOICES
                """.trimIndent(),
            )
        val page = PlanPageState(summary.goals.first(), plan, summary)
        val latest = EditorChange(planChange(operations = """[{"kind":"setDailyMinutes","minutes":45}]""", effect = effect()))
        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                Surface(color = MaterialTheme.colorScheme.surfaceContainerLow) {
                    Column(Modifier.padding(top = 24.dp)) {
                        PlanEditorBody(page.editorState(), PlanEdits(latest = latest), onClose = if (panel) ({}) else null)
                    }
                }
            }
        }
        compose.waitForIdle()
        write(name, compose.onRoot().captureRender().asAndroidBitmap())
    }

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun editorTimeUnderTheFocusSuggestion() = captureEditorTime("plan-editor-time-focus-short", minutes = 90)

    @Test
    @Config(qualifiers = "w411dp-h1500dp-night-xxhdpi")
    fun editorTimeUnderTheFocusSuggestionDark() = captureEditorTime("plan-editor-time-focus-short-dark", minutes = 90, dark = true)

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun editorTimeOnTheFocusSuggestion() = captureEditorTime("plan-editor-time-focus-suggested", minutes = 240)

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun editorTimeWhenNoTimeCoversEverything() = captureEditorTime("plan-editor-time-none", minutes = 240, recommended = null)

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun editorTimeAboveTheFocusSuggestion() = captureEditorTime("plan-editor-time-focus-longer", minutes = 480)

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun editorTimeUnderASuggestionThatCoversEverything() =
        captureEditorTime("plan-editor-time-covers-short", minutes = 90, recommended = 150)

    @Test
    @Config(qualifiers = "w411dp-h3000dp-xhdpi")
    fun editorTimeAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureEditorTime("plan-editor-time-focus-short-font200", minutes = 90)
    }

    /**
     * An exam at [minutes] a day with the time question's answer in: a suggestion of 4 h a day while covering everything
     * takes [recommended] minutes (13 h 25 min by default, null when no time does), or that time when it's 4 h or less.
     */
    private fun captureEditorTime(
        name: String,
        minutes: Int,
        dark: Boolean = false,
        recommended: Long? = 805,
    ) {
        val summary = learnerSummary(kind = "exam", title = "ENEM")
        val fits = recommended != null && minutes >= recommended
        val plan =
            plan(
                """
                "feasibility":{"coreFits":$fits,"coveredShare":${if (fits) 1.0 else 0.32},"deadline":"2027-11-07","deepensMostAsked":false,"fits":$fits,
                 "measure":"exam","timeCovers":$fits},
                "schedule":{"dailyMinutes":$minutes,"dailyTimes":$DAILY_TIMES,"fullCourse":false,"lightWeeks":[],"studyDays":5,"targetDate":"2027-11-07",
                 "targetDateEarlierNotice":false,"targetDateEstimated":false,"targetDateNamedMonth":false,"shape":{"canDiffer":false,"weekdayDays":[1,2,3,4,5],"weekdays":$minutes,
                 "weekend":null,"weekendDays":[]},"weekdayMinutes":[0,$minutes,$minutes,$minutes,$minutes,$minutes,0]}
                """.trimIndent(),
            )
        val page = PlanPageState(summary.goals.first(), plan, summary)
        val found = TimeToCoverState.Answered(planAdviceRevision(plan), timeToCover(recommended = recommended, focus = 240))
        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                Surface(color = MaterialTheme.colorScheme.surfaceContainerLow) {
                    Column(Modifier.padding(top = 24.dp)) { PlanEditorBody(page.editorState(), PlanEdits(timeToCover = found)) }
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
            ApiJson.decodeFromString<PlanChangePreview>(
                """
                {"effect":{"lessonsAdded":6,"lessonsRemoved":0,"topicsAdded":[{"area":"Matemática","topics":["Probabilidade","Estatística"]}]},
                 "finishDate":null,"feasibility":{"coreFits":true,"coveredShare":0.82,"fits":false,"measure":"exam"},"ready":true,"unchanged":false}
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
        advice = advice.copy(status = BasesAdviceAsk.Status.Answered, recommended = PlanBase.Choice.QUICK)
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

    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun callsPartialPathPhone() = captureCallsPath("calls-partial-path-phone")

    @Test
    @Config(qualifiers = "w1280dp-h1600dp-land-xhdpi")
    fun callsPartialPathLarge() = captureCallsPath("calls-partial-path-large")

    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun callsKnownPathPhone() = captureCallsPath("calls-known-path-phone", "known")

    @Test
    @Config(qualifiers = "w1280dp-h1600dp-land-xhdpi")
    fun callsKnownPathLarge() = captureCallsPath("calls-known-path-large", "known")

    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun callsOutOfTimePathPhone() = captureCallsPath("calls-time-path-phone", "time")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun partlyPlannedModulesPhone() {
        show(structure = modulesWithTopicsLeftOut())
        compose.onNode(hasScrollAction()).performScrollToNode(hasText(appPlural(R.plurals.plan_left_out_topics, 2, 2)))
        write("plan-modules-partly-left-out-phone", compose.onRoot().captureRender().asAndroidBitmap())
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun topicsLeftOutOfPathPhone() {
        val original = page()
        val phases =
            original.plan.phases.map { phase ->
                if (phase.state == PlanPhase.State.CURRENT) {
                    phase.copy(leftOut = listOf("Reading and writing CSV files", "Cleaning messy data"))
                } else {
                    phase
                }
            }
        show(exam = original.copy(plan = original.plan.copy(phases = phases)))
        val omittedTopics =
            hasText(appPlural(R.plurals.plan_left_out_topics, 2, 2)) and SemanticsMatcher.keyIsDefined(SemanticsActions.Expand)
        // Opened through its expand action, as TalkBack does, so the render shows the row at rest, without a tap's ripple.
        compose.onNode(omittedTopics).performSemanticsAction(SemanticsActions.Expand)
        compose.onNodeWithText("Cleaning messy data").assertExists()
        write("path-left-out-open-phone", compose.onRoot().captureRender().asAndroidBitmap())
    }

    private fun captureCallsPath(
        name: String,
        outsideReason: String = "skippedBase",
    ) {
        val original = page()
        val phases =
            original.plan.phases.take(2).mapIndexed { index, phase ->
                if (index == 0) {
                    phase.copy(state = PlanPhase.State.LEFT_OUT, notPlannedReason = outsideReason, checkpoint = null)
                } else {
                    phase.copy(state = PlanPhase.State.CURRENT, challengeLeftOut = true, checkpoint = null)
                }
            }
        capture(name, exam = original.copy(plan = original.plan.copy(phases = phases)))
        compose.onNodeWithText(appString(R.string.plan_trickster_not_in_plan)).assertExists()
        if (outsideReason == "known") {
            compose.onNode(hasContentDescription(appString(R.string.plan_skipped_known), substring = true)).assertExists()
            compose.onNodeWithText(appString(R.string.plan_skipped_known)).assertDoesNotExist()
        }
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
        structure: Syllabus? = null,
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
        structure: Syllabus? = null,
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
                            listOf(planChange().copy(kind = "testedOut", lessonsSkipped = 6))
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
                    page().let { it.copy(goal = it.goal.copy(status = LearnerSummaryGoal.Status.PAUSED)) }
                }

                examOver -> {
                    learnerSummary(kind = "exam", title = "ENEM").let {
                        PlanPageState(it.goals.first(), pastDatePlan(), it)
                    }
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
                            if (placementTest == LANGUAGE_TEST_RESULT) {
                                Standing.Language(languageProgress(level = "B2+"), callStarter { error("The capture opens no call") })
                            } else {
                                Standing.Progress(progress(), done = 13, known = 0, total = 46)
                            },
                        structure = structure,
                        links = PlanLinks(navigator, page),
                        resume = Resume.Plain,
                        isSaving = false,
                        onSetStatus = {},
                        focusTest = page.plan.placementTest?.let { test -> { PlanPlacementTestRow(test, onOpen = {}) } },
                        resumeFailure = failure,
                        onAdjust = {},
                    )
                }
            }
        }
    }

    private fun page() = PlanPageState(learnerSummary().goals.first(), learnPlan(), learnerSummary())

    /** A learn goal whose path ends in a module the learner took out of the plan. */
    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun phoneWithAModuleTakenOut() = capture("plan-module-taken-out-phone", exam = takenOutPage())

    @Test
    @Config(qualifiers = "pt-w411dp-h1900dp-xxhdpi")
    fun phoneWithAModuleTakenOutInPortuguese() = capture("plan-module-taken-out-phone-pt", exam = takenOutPage())

    private fun takenOutPage(): PlanPageState {
        val plan = learnPlan()
        val phases =
            plan.phases.map {
                if (it.index == plan.phases.last().index) it.copy(state = PlanPhase.State.LEFT_OUT, notPlannedReason = "skipped") else it
            }
        return PlanPageState(learnerSummary().goals.first(), plan.copy(phases = phases), learnerSummary())
    }

    private fun write(
        name: String,
        bitmap: Bitmap,
    ) {
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
    }

    private companion object {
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
            """{"objective":{"low":62,"high":68},"objectiveMax":100,"combined":null,"max":200,
            "parts":[{"name":"Written test","max":100,"minimum":{"unit":"points","value":50},"range":null,"standing":"unmeasured","scale":"points",
              "tasks":[{"key":"short","name":"30-line question","max":30,"range":null},{"key":"long","name":"60-line question","max":70,"range":null}]}]}"""

        /** What learners see today: no rubric has passed its check, so the written test is graded by level. */
        val WRITTEN_LEVELS =
            """{"objective":{"low":62,"high":68},"objectiveMax":100,"combined":null,"max":200,
            "parts":[{"name":"Written test","max":100,"minimum":{"unit":"points","value":50},"range":null,"standing":"unmeasured","scale":"levels",
              "tasks":[{"key":"short","name":"30-line question","max":30,"range":null},{"key":"long","name":"60-line question","max":70,"range":null}]}]}"""

        val WRITTEN_AFTER =
            """{"objective":{"low":62,"high":68},"objectiveMax":100,"combined":{"low":118,"high":131},"max":200,
            "parts":[{"name":"Written test","max":100,"minimum":{"unit":"points","value":50},"range":{"low":56,"high":63},"standing":"met",
              "tasks":[{"key":"short","name":"30-line question","max":30,"range":{"low":17,"high":19}},
               {"key":"long","name":"60-line question","max":70,"range":{"low":39,"high":44}}]}]}"""

        val WRITTEN_BELOW =
            """{"objective":{"low":62,"high":68},"objectiveMax":100,"combined":{"low":103,"high":115},"max":200,
            "parts":[{"name":"Written test","max":100,"minimum":{"unit":"points","value":50},"range":{"low":41,"high":47},"standing":"below",
              "tasks":[{"key":"short","name":"30-line question","max":30,"range":{"low":12,"high":14}},
               {"key":"long","name":"60-line question","max":70,"range":{"low":29,"high":33}}]}]}"""

        val WRITTEN_OVERLAPS =
            """{"objective":{"low":62,"high":68},"objectiveMax":100,"combined":{"low":109,"high":122},"max":200,
            "parts":[{"name":"Written test","max":100,"minimum":{"unit":"points","value":50},"range":{"low":47,"high":54},"standing":"overlaps",
              "tasks":[{"key":"short","name":"30-line question","max":30,"range":{"low":14,"high":16}},
               {"key":"long","name":"60-line question","max":70,"range":{"low":33,"high":38}}]}]}"""

        val WRITTEN_UNMEASURED =
            """{"objective":{"low":62,"high":68},"objectiveMax":100,"combined":{"low":118,"high":131},"max":200,
            "parts":[{"name":"Written test","max":100,"minimum":{"unit":"points","value":50},"range":{"low":56,"high":63},"standing":"unmeasured",
              "scale":"points","tasks":[{"key":"short","name":"30-line question","max":30,"range":{"low":17,"high":19}},
               {"key":"long","name":"60-line question","max":70,"range":{"low":39,"high":44}}]}]}"""

        const val LANGUAGE_CHOICE =
            """{"group":"Língua estrangeira","leftOut":{"examPoints":null,"examQuestions":180,"name":"Língua estrangeira","points":null,"questions":5},
             "options":[{"name":"Inglês","shortName":null},{"name":"Espanhol","shortName":null}],"subjects":[],"take":1,"required":false}"""

        const val MODULES_CHOICE =
            """{"group":"Módulos","leftOut":{"examPoints":null,"examQuestions":null,"name":"Módulos","points":null,"questions":48},
             "options":[{"name":"Biología","shortName":null},{"name":"Química","shortName":null},{"name":"Derecho","shortName":null},
              {"name":"Premedicina","shortName":null}],"subjects":["Biología"],"take":2,"required":false}"""

        val EDITOR_CHOICES =
            """
            "examChoices":[$LANGUAGE_CHOICE,$MODULES_CHOICE],
            "bases":{"daysLeft":12,"knownCount":1,"items":[
             {"area":"Matemática","choice":"essential","choices":["deep","essential","quick","skip"],
              "minutes":{"deep":120,"essential":40,"quick":10},"name":"Frações","neededFor":["Probabilidade"],
              "skillId":"6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b01","studied":false},
             {"area":"Matemática","choice":"essential","choices":["deep","essential","quick","skip"],
              "minutes":{"deep":90,"essential":30,"quick":10},"name":"Razão e proporção","neededFor":[],
              "skillId":"6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b02","studied":false},
             {"area":"Linguagens","choice":"essential","choices":["deep"],
              "minutes":{"deep":60,"essential":20,"quick":10},"name":"Classes de palavras","neededFor":[],
              "skillId":"6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b03","studied":true}]},
            "tools":[{"choice":null,"essential":true,"later":false,"name":"Spreadsheet (Google Sheets or Excel)","system":null},
             {"choice":"have","essential":false,"later":false,"name":"Scientific calculator","system":null},
             {"choice":null,"essential":false,"later":true,"name":"Python","system":null}]
            """.trimIndent()
    }
}

private const val NOT_STARTED =
    """{"state":"notStarted","offer":{"minutes":6,"questions":6},"sessionQuestions":"off","suggestsFocus":true}"""
private const val SITTING =
    """{"state":"sitting","offer":{"minutes":3,"questions":3},"sitting":{"answered":2,"questions":6},"sessionQuestions":"off","suggestsFocus":true}"""
private const val CHECKED =
    """{"state":"checked","offer":{"minutes":6,"questions":6},"sessionQuestions":"on","suggestsFocus":true}"""

private val PAUSED = CHECKED.replace(""""sessionQuestions":"on"""", """"sessionQuestions":"paused"""")

private fun focusTest(json: String) = ApiJson.decodeFromString<com.zoonk.api.models.FocusTestSummary>(json)

private fun com.zoonk.api.models.Plan.withFocusTest(json: String) = copy(focusTest = focusTest(json))

/** A plan whose date passed, which a plan only is with a date in the past. */
private fun pastDatePlan() =
    plan(""""status":{"kind":"pastDate","lessons":4}""").let {
        it.copy(schedule = it.schedule.copy(targetDate = LocalDate(2026, 10, 20)))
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
        "Web apps" to "Languages",
        "Flask" to "Reading and interpretation",
        "Projects" to "Humanities",
    )

private fun PlanPhase.asEnem() =
    copy(name = ENEM_NAMES[name] ?: name, chapters = chapters.map { it.copy(title = ENEM_NAMES[it.title] ?: it.title) })
