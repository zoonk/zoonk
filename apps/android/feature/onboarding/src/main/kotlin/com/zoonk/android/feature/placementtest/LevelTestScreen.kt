package com.zoonk.android.feature.placementtest

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.LocalEventTracker
import com.zoonk.android.data.TestContext
import com.zoonk.android.data.TestRow
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.focustest.Pressed
import com.zoonk.android.feature.onboarding.setup.InterfaceOffer
import com.zoonk.android.feature.onboarding.setup.LevelRow
import com.zoonk.android.feature.onboarding.setup.LevelTestSteps
import com.zoonk.android.feature.onboarding.setup.LocalSetupSpeech
import com.zoonk.android.feature.onboarding.setup.PlanAttempt
import com.zoonk.android.feature.onboarding.setup.SetupContent
import com.zoonk.android.feature.onboarding.setup.StepLoading
import com.zoonk.android.feature.onboarding.setup.isPending
import com.zoonk.android.feature.onboarding.setup.savedResult
import com.zoonk.android.feature.onboarding.setup.skillName
import com.zoonk.android.feature.plan.levelTestName
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.LevelRangeBar
import com.zoonk.android.ui.components.LinkButton
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.languageName
import com.zoonk.api.models.LanguageLevelTest
import com.zoonk.api.models.LanguageLevelTestResult
import com.zoonk.api.models.LanguageLevelTestResultLevelsInner
import com.zoonk.api.models.LanguageLevelTestResultResultRangesValue
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.PlanPlacementTest
import kotlinx.coroutines.launch
import java.util.UUID

/**
 * `/level-test`: a language course's level test from its plan, and its level test-outs. Other courses have none, so
 * they go to the plan, as main redirects.
 */
@Composable
fun LevelTestScreen(
    route: AppRoute.LevelTest,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val summary by app.learnerSummary.summary.collectShown()
    val goal = summary.value?.goals?.firstOrNull { goal -> route.goalId?.let { goal.id.toString() == it } ?: goal.isActive }
    val language = goal?.kind == LearnerSummaryGoal.Kind.LANGUAGE && goal.targetLanguage != null
    val elsewhere = AppRoute.Plan().takeIf { goal != null && !language }
    CompositionLocalProvider(LocalSetupSpeech provides app.speech) {
        TestTask(app.learnerSummary.summary, summary, goal, elsewhere, navigator) { _, onSitting ->
            goal?.takeIf { language }?.let { LevelTestPlanFlow(it, route.testOut, app, navigator, onSitting) }
        }
    }
}

@Composable
private fun ColumnScope.LevelTestPlanFlow(
    goal: LearnerSummaryGoal,
    testOutFirst: Boolean,
    app: AppContainer,
    navigator: AppNavigator,
    onSitting: (Sitting?) -> Unit,
) {
    val goalId = goal.id.toString()
    val targetLanguage = goal.targetLanguage.orEmpty()
    val store = app.onboarding
    val tracker = LocalEventTracker.current
    val vm = viewModel(key = "level-test-plan:$goalId") { LevelTestPlanViewModel(goalId, store, createSavedStateHandle()) }
    VisitOf(vm.visit)
    val planResource = app.plans.plan[goal.id]
    val plan by planResource.collectShown()
    val scope = rememberCoroutineScope()
    val row = (plan.value?.plan?.placementTest as? PlanPlacementTest.PlanPlacementTestLanguageValue)?.value
    val testOutLevel = row?.nextTestOutLevel?.value
    val testResource = store.levelTest(goalId, null)
    val opened by testResource.collectShown()
    var retaking by rememberSaveable(goalId) { mutableStateOf(false) }
    val saved =
        opened.value?.takeUnless { retaking || (testOutFirst && testOutLevel != null) }?.let { latest ->
            latest.openAttemptId?.let { latest.savedResult(it) }
        }
    val open = opened.value?.takeIf { !it.isFinished }?.openAttemptId
    LaunchedEffect(open) { open?.let(vm::resume) }
    val attempt = vm.attemptId
    val test = languageTest(goalId, onboarding = false, opened.value)
    val testOut = { level: String ->
        navigator.closeTask()
        navigator.open(AppRoute.TestOut(level = level))
    }

    when {
        attempt != null -> {
            LevelTestSteps(
                goalId = goalId,
                targetLanguage = targetLanguage,
                store = store,
                navigator = navigator,
                onSitting = onSitting,
                plan =
                    PlanAttempt(attempt, onLeave = navigator::closeTask, leaving = false, visit = vm.sitting) { result ->
                        val undo = rememberPlacementUndo(app.plans, goal.id, result.result?.takeIf { it.lessonsSkipped > 0 }?.changeId)
                        // Undo puts the skipped lessons back, so the next lesson may be one of them.
                        val lesson = result.result?.nextLesson?.takeIf { undo?.restoredLessons == null }
                        LevelResult(
                            result = result,
                            targetLanguage = targetLanguage,
                            testOutLevel = testOutLevel,
                            pressed = vm.pressed,
                            failed = vm.failed,
                            action =
                                stringResource(
                                    if (lesson !=
                                        null
                                    ) {
                                        R.string.placementtest_start_lesson
                                    } else {
                                        R.string.placementtest_done
                                    },
                                ),
                            onAction = {
                                navigator.closeTask()
                                lesson?.let {
                                    tracker.track(AnalyticsEvent.TestLessonStarted(test, it.id.toString()))
                                    navigator.open(AppRoute.Lesson(it.id.toString()))
                                }
                            },
                            onTestOut = testOut,
                            undo = undo,
                        )
                    },
            )
        }

        saved != null && !plan.isPending -> {
            val undo = rememberPlacementUndo(app.plans, goal.id, saved.result?.takeIf { it.lessonsSkipped > 0 }?.changeId)
            LevelResult(
                result = saved,
                targetLanguage = targetLanguage,
                testOutLevel = testOutLevel,
                pressed = vm.pressed,
                failed = vm.failed,
                action = stringResource(R.string.placementtest_done),
                onAction = navigator::closeTask,
                onTestOut = testOut,
                onRetake = { retaking = true },
                undo = undo,
            )
        }

        // The offer's test-out card and its picked choice come from the plan, so it waits for it.
        opened.isPending || open != null || plan.isPending -> {
            StepLoading()
        }

        opened is LoadState.Failed -> {
            SetupContent { LoadFailedMessage(onRetry = { scope.launch { testResource.refresh() } }) }
        }

        plan is LoadState.Failed -> {
            SetupContent { LoadFailedMessage(onRetry = { scope.launch { planResource.refresh() } }) }
        }

        else -> {
            val read = opened.value
            val cards =
                listOfNotNull(
                    testCard(
                        TestRow.Quick,
                        levelTestName(targetLanguage),
                        read?.total?.toInt(),
                        read?.estimatedMinutes?.toInt(),
                    ),
                    testOutLevel?.let {
                        OfferCard(
                            TestRow.TestOut,
                            stringResource(R.string.placementtest_test_out, it),
                            LearnKind.Mock,
                            line = stringResource(R.string.placementtest_test_out_description, it),
                        )
                    },
                )
            TestOffer(
                title = stringResource(R.string.placementtest_start_title),
                sentence = stringResource(R.string.placementtest_choose_description),
                cards = cards,
                initial = if (testOutFirst && testOutLevel != null) TestRow.TestOut else TestRow.Quick,
                pressed = vm.pressed,
                failed = vm.failed,
                onChoose = { if (it == TestRow.TestOut) testOutLevel?.let(testOut) else vm.start() },
                test = test,
                onNotNow = {
                    tracker.track(AnalyticsEvent.TestSkipped(test))
                    navigator.closeTask()
                },
            )
        }
    }
}

/** A language's level test for analytics: its ceiling and the open attempt, once the read has them. */
internal fun languageTest(
    goalId: String,
    onboarding: Boolean,
    read: LanguageLevelTest?,
    attemptId: UUID? = read?.openAttemptId,
) = TestContext(
    goalId = goalId,
    test = TestContext.Kind.Language,
    surface = if (onboarding) TestContext.Surface.Onboarding else TestContext.Surface.Plan,
    questions = read?.total,
    attemptId = attemptId?.toString(),
)

/** The test read without an attempt: the latest sitting, which a new visit goes on with until it has a result. */
internal val LanguageLevelTest.openAttemptId: UUID?
    get() =
        when (this) {
            is LanguageLevelTest.LanguageLevelTestUnknownValue -> null
            is LanguageLevelTest.LanguageLevelTestPreparingValue -> value.attemptId
            is LanguageLevelTest.LanguageLevelTestReadyValue -> value.attemptId
        }

/** The read's latest sitting has its own result; a retake's read still carries the earlier test's until it ends. */
internal val LanguageLevelTest.isFinished: Boolean
    get() {
        val result =
            when (this) {
                is LanguageLevelTest.LanguageLevelTestUnknownValue -> null
                is LanguageLevelTest.LanguageLevelTestPreparingValue -> value.result
                is LanguageLevelTest.LanguageLevelTestReadyValue -> value.result
            }
        return result != null && result.attemptId == openAttemptId
    }

internal val LanguageLevelTest.total: Long
    get() =
        when (this) {
            is LanguageLevelTest.LanguageLevelTestUnknownValue -> 0
            is LanguageLevelTest.LanguageLevelTestPreparingValue -> value.total
            is LanguageLevelTest.LanguageLevelTestReadyValue -> value.total
        }

internal val LanguageLevelTest.estimatedMinutes: Long
    get() =
        when (this) {
            is LanguageLevelTest.LanguageLevelTestUnknownValue -> 0
            is LanguageLevelTest.LanguageLevelTestPreparingValue -> value.estimatedMinutes
            is LanguageLevelTest.LanguageLevelTestReadyValue -> value.estimatedMinutes
        }

/**
 * Main's `LevelResult`: each skill's range ("Not tested yet" for one whose questions weren't finished), what the test
 * skipped, and the lesson the plan goes on with.
 */
@Composable
internal fun ColumnScope.LevelResult(
    result: LanguageLevelTestResult,
    targetLanguage: String,
    testOutLevel: String?,
    pressed: Pressed?,
    failed: Boolean,
    action: String,
    onAction: () -> Unit,
    onTestOut: (String) -> Unit,
    onRetake: (() -> Unit)? = null,
    undo: PlacementUndoViewModel? = null,
    busy: Boolean = false,
    /** Onboarding's quiet offer to use the app in the learner's own language, under what the test found. */
    appLanguage: String? = null,
) {
    val lessons = result.result?.lessonsSkipped?.toInt() ?: 0
    val ranges = result.result?.ranges.orEmpty()
    val start = result.result?.startLevel?.value
    TestOutcome(
        title =
            if (start != null) {
                stringResource(R.string.placementtest_start_level, levelLabel(start))
            } else {
                stringResource(R.string.placementtest_your_level, languageName(targetLanguage, currentLocale()))
            },
        lead = null,
        action = action,
        onAction = onAction,
        busy = busy || pressed == Pressed.Main,
        enabled = !busy && pressed != Pressed.Other,
        failed = failed,
        undo = undo,
    ) {
        val skipped = if (undo?.restoredLessons == null) lessons else 0
        SkippedCaption(skipped) {
            LevelRanges(
                startLevel = start,
                ranges = ranges,
                captioned = skipped > 0,
                startingSkill = if (undo?.restoredLessons == null) result.result?.startingSkill?.value else null,
            )
        }
        result.result
            ?.nextLesson
            ?.takeIf { undo?.restoredLessons == null }
            ?.let { UpNext(it.title) }

        onRetake?.let {
            LinkButton(
                stringResource(R.string.placementtest_take_test_again),
                onClick = it,
                enabled = !busy && pressed == null && undo?.saving != true,
            )
        }
        if (testOutLevel != null && onRetake == null && undo?.restoredLessons == null) {
            LinkButton(
                text = stringResource(R.string.placementtest_skip_level, testOutLevel),
                onClick = { onTestOut(testOutLevel) },
                enabled = pressed != Pressed.Main && undo?.saving != true,
                busy = pressed == Pressed.Other,
            )
        }
        appLanguage?.let { InterfaceOffer(it) }
    }
}

@Composable
private fun levelLabel(code: String): String {
    val name =
        when (code) {
            "A1" -> R.string.catalog_level_beginner
            "A2" -> R.string.placementtest_elementary
            "B1" -> R.string.catalog_level_intermediate
            "B2" -> R.string.placementtest_upper_intermediate
            "C1" -> R.string.catalog_level_advanced
            "C2" -> R.string.placementtest_proficient
            else -> return code
        }
    return "$code (${stringResource(name)})"
}

@Composable
private fun LevelRanges(
    startLevel: String?,
    startingSkill: String?,
    ranges: Map<String, LanguageLevelTestResultResultRangesValue>,
    captioned: Boolean,
) {
    RANGE_SKILLS.forEachIndexed { index, (key, skill) ->
        if (index > 0) HorizontalDivider()
        val range = ranges[key]
        val label =
            when {
                range == null -> stringResource(R.string.placementtest_not_tested)
                range.low.value == range.high.value -> levelLabel(range.low.value)
                else -> stringResource(R.string.placementtest_range, levelLabel(range.low.value), levelLabel(range.high.value))
            }
        val setsStart = key == startingSkill && range != null
        val description =
            if (setsStart) {
                stringResource(if (key == READING) R.string.placementtest_reading_start else R.string.placementtest_listening_start)
            } else {
                null
            }
        LevelRow(skillName(skill), label, range == null, description) {
            if (range != null) RangeMeter(range, if (setsStart) startLevel else null)
        }
    }
    if (captioned) HorizontalDivider()
}

@Composable
private fun RangeMeter(
    range: LanguageLevelTestResultResultRangesValue,
    start: String?,
) {
    Box(contentAlignment = Alignment.Center) {
        LevelRangeBar(CEFR_LEVELS.indexOf(range.low.value), CEFR_LEVELS.indexOf(range.high.value))
        if (start != null) {
            Row(Modifier.fillMaxWidth().clearAndSetSemantics {}, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                CEFR_LEVELS.forEach { band ->
                    Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                        if (band == start) {
                            Text(
                                band,
                                modifier =
                                    Modifier
                                        .background(
                                            MaterialTheme.colorScheme.onSurface,
                                            CircleShape,
                                        ).padding(horizontal = 6.dp, vertical = 2.dp),
                                color = MaterialTheme.colorScheme.surface,
                                style = MaterialTheme.typography.labelSmall,
                                maxLines = 1,
                            )
                        }
                    }
                }
            }
        }
    }
}

private val CEFR_LEVELS = listOf("A1", "A2", "B1", "B2", "C1", "C2")

private const val READING = "reading"
private const val LISTENING = "listening"

private val RANGE_SKILLS =
    listOf(
        READING to LanguageLevelTestResultLevelsInner.Skill.READING,
        LISTENING to LanguageLevelTestResultLevelsInner.Skill.LISTENING,
    )
