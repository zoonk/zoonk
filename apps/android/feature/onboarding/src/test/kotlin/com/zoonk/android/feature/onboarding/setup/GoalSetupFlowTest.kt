package com.zoonk.android.feature.onboarding.setup

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasProgressBarRangeInfo
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationEvent
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.onboarding.EXAM_GOAL_ID
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GOAL_ID
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.adviceOf
import com.zoonk.android.feature.onboarding.coverOf
import com.zoonk.android.feature.onboarding.planOf
import com.zoonk.android.feature.onboarding.setupView
import com.zoonk.android.feature.onboarding.syllabusOf
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.testing.appLocale
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.hasAppText
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.OnboardingAnswerInput
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.time.DayOfWeek
import kotlin.time.Duration

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class GoalSetupFlowTest {
    @get:Rule
    val rule: ComposeContentTestRule = createComposeRule()

    private val api = FakeOnboardingApi()
    private val planApi =
        FakePlanApi().apply {
            shownPlan = planOf()
            shownSyllabus = syllabusOf(emptyList(), kind = "modules")
        }

    @get:Rule
    val folder = TemporaryFolder()

    private val ana = AuthenticatedSession("ana", "token-a", "local-a")
    private val session = FakeSession(ana)
    private val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
    private val background = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var screen by mutableIntStateOf(0)
    private var drafts by mutableStateOf<SetupDrafts?>(null)
    private lateinit var navigator: AppNavigator

    private val spinning = hasProgressBarRangeInfo(ProgressBarRangeInfo.Indeterminate)

    private fun pickTime(
        from: String,
        to: String,
    ) {
        rule.onNodeWithContentDescription("${appString(R.string.onboarding_schedule_time_label)}, $from").performScrollTo().performClick()
        rule
            .onNodeWithText(to)
            .performScrollTo()
            .assertIsDisplayed()
            .performClick()
        rule.onNodeWithContentDescription("${appString(R.string.onboarding_schedule_time_label)}, $to").assertExists()
        // A new time asks the plan once the picks settle.
        rule.mainClock.advanceTimeBy(1_000)
    }

    private fun draftStore() =
        DraftStore(folder.newFolder(), background, debounce = Duration.ZERO).also {
            runBlocking { it.follow { DraftsChange(next = ana.accountId) } }
        }

    // Blocking the main thread to read it could deadlock with the screen's own read, which resumes there.
    private fun SetupDrafts.reason() = words(GOAL_ID, "reason").value.stateIn(background, SharingStarted.Eagerly, null)

    private fun show(restoration: StateRestorationTester? = null) {
        val store = OnboardingStore(api, cache, session) { SignInResult.SignedIn }
        val plans = PlanStore(planApi, cache)
        val setContent: (@Composable () -> Unit) -> Unit = restoration?.let { it::setContent } ?: rule::setContent
        setContent {
            ZoonkTheme {
                CompositionLocalProvider(LocalSetupDrafts provides drafts) {
                    key(
                        screen,
                    ) {
                        navigator = rememberAppNavigator()
                        GoalSetupScreen(AppRoute.GoalSetup(GOAL_ID), store, plans, isGuest = false, navigator)
                    }
                }
            }
        }
    }

    @Test
    fun finishLaterWaitsForBothQueuedAnswers() {
        val first = CompletableDeferred<Unit>()
        val second = CompletableDeferred<Unit>()
        queueTwoAnswers(first, second)

        rule.onNodeWithContentDescription(appString(R.string.onboarding_more)).performClick()
        rule.onNodeWithText(appString(R.string.onboarding_finish_later)).performClick()
        rule.runOnIdle { assertEquals(AppRoute.GoalSetup(GOAL_ID), navigator.currentRoute) }
        rule.onNodeWithText(appString(R.string.onboarding_finish_later)).assertIsNotEnabled()

        first.complete(Unit)
        rule.runOnIdle {
            assertEquals(2, api.answers.size)
            assertEquals(AppRoute.GoalSetup(GOAL_ID), navigator.currentRoute)
        }

        second.complete(Unit)
        rule.runOnIdle { assertEquals(AppRoute.Today, navigator.currentRoute) }
    }

    @Test
    fun backingOutStaysOnSetupWhenTheLastSaveFailsAndLeavesOnTheNextBackAfterRetry() {
        val first = CompletableDeferred<Unit>()
        val second = CompletableDeferred<Unit>()
        var fails = true
        queueTwoAnswers(first, second) { if (fails) throw ApiException(ApiError.Network) }

        repeat(3) { rule.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick() }
        rule.runOnIdle { assertEquals(AppRoute.GoalSetup(GOAL_ID), navigator.currentRoute) }
        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).assertIsNotEnabled()

        first.complete(Unit)
        second.complete(Unit)
        rule.onNodeWithText(appString(R.string.practice_save_error)).assertIsDisplayed()
        rule.runOnIdle { assertEquals(AppRoute.GoalSetup(GOAL_ID), navigator.currentRoute) }

        rule.runOnIdle { fails = false }
        rule.onNodeWithText(appString(R.string.practice_try_again)).performClick()
        rule.runOnIdle {
            assertEquals(3, api.answers.size)
            assertEquals(AppRoute.GoalSetup(GOAL_ID), navigator.currentRoute)
        }

        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()
        rule.runOnIdle { assertEquals(AppRoute.Today, navigator.currentRoute) }
    }

    private fun queueTwoAnswers(
        first: CompletableDeferred<Unit>,
        second: CompletableDeferred<Unit>,
        onSecond: () -> Unit = {},
    ) {
        api.setup = { setupView(listOf("purpose", "level", "buddy", "plan")) }
        api.answerGate = first
        api.reply = { _, answer ->
            if (answer is OnboardingAnswerInput.OnboardingAnswerInputPurposeValue) {
                api.answerGate = second
                setupView(listOf("level", "buddy", "plan"))
            } else {
                onSecond()
                setupView(listOf("buddy", "plan"))
            }
        }
        show()
        rule.runOnIdle { navigator.open(AppRoute.GoalSetup(GOAL_ID)) }

        rule.onNodeWithText(appString(R.string.onboarding_purpose_overview)).performScrollTo().performClick()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.mainClock.advanceTimeBy(500)
        rule.onNodeWithText(appString(R.string.onboarding_level_none)).performScrollTo().performClick()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.onNodeWithText(appString(R.string.onboarding_buddy_title)).assertExists()
        rule.runOnIdle { assertEquals(1, api.answers.size) }
    }

    @Test
    fun aReasonThatNamesAnExamMovesTheSetupToTheExamGoalAndItsRun() {
        api.setup = { setupView(listOf("reason", "plan"), kind = "language", decidesWhatFollows = listOf("reason")) }
        api.reply = { _, _ -> setupView(listOf("targetDate", "plan"), goalId = EXAM_GOAL_ID, kind = "exam") }
        api.generationId = { goalId -> "run-of-$goalId".takeIf { goalId == GOAL_ID } }
        show()

        rule.onNodeWithText(appString(R.string.onboarding_reason_title)).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.onboarding_reason_certificate)).performScrollTo().performClick()
        rule.onNode(hasSetTextAction()).performTextInput("DELE B2 in May")
        api.generationReads.clear()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()

        rule.onNodeWithText(appString(R.string.onboarding_date_title)).assertIsDisplayed()
        assertEquals(listOf(EXAM_GOAL_ID), api.generationReads.distinct())
        api.reply = { goalId, _ -> setupView(listOf("plan"), goalId = goalId) }
        // A reply comes back in about a second, past the moment a second tap is taken for the first.
        rule.mainClock.advanceTimeBy(1_000)
        rule.onNodeWithText(appString(R.string.onboarding_skip)).performClick()
        rule.waitForIdle()

        assertEquals(listOf(GOAL_ID, EXAM_GOAL_ID), api.answers.map { it.first })
    }

    @Test
    fun theTimeShowsAtOnceAndThePlansSuggestionIsAnOfferThatNeverChangesThePick() {
        api.setup = { setupView(listOf("schedule", "plan"), kind = "exam", targetDate = "2030-11-08") }
        api.cover = { coverOf(recommended = 45) }
        api.coverGate = CompletableDeferred()
        api.coverGateAfter = 0
        show()

        val time = "${appString(R.string.onboarding_schedule_time_label)}, ${formatMinutes(30, appLocale())}"
        rule.onNodeWithContentDescription(time).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).assertIsEnabled()

        api.coverGate?.complete(Unit)
        rule.mainClock.advanceTimeBy(1_000)

        rule.onNodeWithContentDescription(time).assertIsDisplayed()
        rule
            .onNodeWithText(appString(R.string.plan_use_suggested_time, formatMinutes(45, appLocale())))
            .performScrollTo()
            .assertIsDisplayed()
    }

    @Test
    fun continueIsNeverHeldByAdviceAndMovesOnToThePlansWaitAtOnce() {
        api.setup = { setupView(listOf("schedule", "plan")) }
        api.adviceGate = CompletableDeferred()
        api.answerGate = CompletableDeferred()
        show()

        rule.onNodeWithText(appString(R.string.onboarding_continue)).assertIsEnabled().performClick()
        rule.mainClock.advanceTimeBy(500)

        rule.onNodeWithText(appString(R.string.onboarding_schedule_title)).assertDoesNotExist()
        rule.onNode(spinning).assertIsDisplayed()
        assertEquals(30L, (api.answers.single().second as OnboardingAnswerInput.OnboardingAnswerInputScheduleValue).value.dailyMinutes)
    }

    @Test
    fun oneTimeSearchGoesOutAtATimeAndTheLatestDaysAskNext() {
        api.setup = { setupView(listOf("schedule", "plan"), kind = "exam", targetDate = "2030-11-08") }
        api.cover = { coverOf(recommended = 45) }
        api.coverGate = CompletableDeferred()
        show()

        for (day in listOf(weekday(DayOfWeek.FRIDAY), weekday(DayOfWeek.THURSDAY), weekday(DayOfWeek.WEDNESDAY))) {
            rule.onNodeWithContentDescription(day).performScrollTo().performClick()
            rule.mainClock.advanceTimeBy(1_000)
        }
        api.coverGate?.complete(Unit)
        rule.mainClock.advanceTimeBy(1_000)

        assertEquals(listOf(5, 4, 2), api.coverAsks.map { it.studyDays.orEmpty().size })
        assertEquals(1, api.coverMostAtOnce)
    }

    @Test
    fun daysChangedBeforeTheFirstTimeArrivesAskOnlyOnceItHas() {
        api.setup = { setupView(listOf("schedule", "plan"), kind = "exam", targetDate = "2030-11-08") }
        api.cover = { coverOf(recommended = 45) }
        api.coverGate = CompletableDeferred()
        api.coverGateAfter = 0
        show()

        for (day in listOf(weekday(DayOfWeek.FRIDAY), weekday(DayOfWeek.THURSDAY))) {
            rule.onNodeWithContentDescription(day).performScrollTo().performClick()
            rule.mainClock.advanceTimeBy(1_000)
        }
        api.coverGate?.complete(Unit)
        rule.mainClock.advanceTimeBy(1_000)

        assertEquals(listOf(5, 3), api.coverAsks.map { it.studyDays.orEmpty().size })
        assertEquals(1, api.coverMostAtOnce)
    }

    @Test
    fun daysChangedJustBeforeTheScreenIsRebuiltWaitForTheTimeSearchOut() {
        api.setup = { setupView(listOf("schedule", "plan"), kind = "exam", targetDate = "2030-11-08") }
        api.cover = { coverOf(recommended = 45) }
        api.coverGate = CompletableDeferred()
        val restoration = StateRestorationTester(rule)
        show(restoration = restoration)

        rule.onNodeWithContentDescription(weekday(DayOfWeek.FRIDAY)).performScrollTo().performClick()
        rule.mainClock.advanceTimeBy(1_000)
        rule.onNodeWithContentDescription(weekday(DayOfWeek.THURSDAY)).performScrollTo().performClick()
        restoration.emulateSavedInstanceStateRestore()
        rule.mainClock.advanceTimeBy(1_000)
        api.coverGate?.complete(Unit)
        rule.mainClock.advanceTimeBy(1_000)

        assertEquals(1, api.coverMostAtOnce)
        assertEquals(listOf(5, 4, 3), api.coverAsks.map { it.studyDays.orEmpty().size })
    }

    @Test
    fun daysChangedOnAReopenedSetupWaitForTheTimeSearchLeftOut() {
        api.setup = { setupView(listOf("schedule", "plan"), kind = "exam", targetDate = "2030-11-08") }
        api.cover = { coverOf(recommended = 45) }
        api.coverGate = CompletableDeferred()
        show()

        rule.onNodeWithContentDescription(weekday(DayOfWeek.FRIDAY)).performScrollTo().performClick()
        rule.mainClock.advanceTimeBy(1_000)
        screen++
        rule.mainClock.advanceTimeBy(1_000)
        rule.onNodeWithContentDescription(weekday(DayOfWeek.THURSDAY)).performScrollTo().performClick()
        rule.mainClock.advanceTimeBy(1_000)
        api.coverGate?.complete(Unit)
        rule.mainClock.advanceTimeBy(1_000)

        assertEquals(1, api.coverMostAtOnce)
    }

    @Test
    fun theTimeIsAskedAgainAsSoonAsTheRunSaysThePlanIsMade() {
        api.setup = { setupView(listOf("schedule", "plan"), kind = "exam", targetDate = "2030-11-08") }
        api.generationId = { "run-1" }
        val events = MutableSharedFlow<GenerationEvent>(replay = 1)
        api.events = events
        var ready = false
        api.cover = { coverOf(recommended = 45, ready = ready) }
        show()
        rule.mainClock.advanceTimeBy(500)
        rule.onNodeWithText(appString(R.string.onboarding_reveal_building_title)).performScrollTo().assertIsDisplayed()

        ready = true
        events.tryEmit(GenerationEvent(status = "completed", step = "createPlan"))
        rule.mainClock.advanceTimeBy(500)

        rule
            .onNode(hasAppText(R.string.plan_time_suggest_exam, formatMinutes(45, appLocale()), null))
            .performScrollTo()
            .assertIsDisplayed()
    }

    @Test
    fun aFirstTimeAskThatHangsOnThePlansWaitOffersToReconnect() {
        api.setup = { setupView(listOf("schedule", "plan"), kind = "exam", targetDate = "2030-11-08", planReady = false) }
        api.generationId = { "run-1" }
        api.cover = { coverOf(recommended = 45) }
        api.coverGateAfter = 0
        api.coverGate = CompletableDeferred()
        show()

        rule.mainClock.advanceTimeBy(46_000)
        rule.onNodeWithText(appString(R.string.generation_reconnect)).performScrollTo().performClick()
        rule.onNodeWithText(appString(R.string.generation_connection_lost)).assertDoesNotExist()

        api.coverGate?.complete(Unit)
        rule.mainClock.advanceTimeBy(1_000)
        rule.onNodeWithText(appString(R.string.onboarding_schedule_title)).assertIsDisplayed()
    }

    @Test
    fun aShorterTimeOnADatedGoalAsksNothingAndOffersTheSuggestion() {
        api.setup = { setupView(listOf("schedule", "plan"), kind = "exam", targetDate = "2030-11-08") }
        api.cover = { coverOf(recommended = 45) }
        var reads = 0
        api.advice = {
            reads++
            adviceOf(0.6)
        }
        show()
        pickTime(from = formatMinutes(30, appLocale()), to = formatMinutes(15, appLocale()))
        rule.waitForIdle()

        rule
            .onNode(hasAppText(R.string.plan_time_suggest_exam, formatMinutes(45, appLocale()), null))
            .performScrollTo()
            .assertIsDisplayed()
        rule
            .onNodeWithText(
                appString(R.string.plan_use_suggested_time, formatMinutes(45, appLocale())),
            ).performScrollTo()
            .assertIsDisplayed()
        assertEquals(0, reads)
    }

    @Test
    fun theFinishStopsAskingAfterItsLoadAndThreeFailedPollsAndTryAgainAsksAgain() {
        api.setup = { setupView(listOf("schedule", "plan")) }
        var reads = 0
        api.advice = {
            reads++
            throw ApiException(ApiError.Unavailable)
        }
        show()

        rule.waitForIdle()
        repeat(3) {
            rule.mainClock.advanceTimeBy(3_000)
            rule.waitForIdle()
        }
        rule.runOnIdle { assertEquals(4, reads) }
        rule.onNodeWithText(appString(R.string.plan_time_finish_failed)).performScrollTo().assertIsDisplayed()

        api.advice = { adviceOf(null, endDate = kotlinx.datetime.LocalDate(2027, 3, 15), targetDate = null) }
        rule.onNodeWithText(appString(R.string.generation_try_again)).performScrollTo().performClick()
        rule.waitForIdle()

        rule.onNodeWithText(appString(R.string.onboarding_reveal_estimated_finish)).performScrollTo().assertIsDisplayed()
    }

    @Test
    fun unsentWordsComeBackWhenTheScreenIsRebuiltAndGoOnceTheAnswerSaves() {
        val saved = SetupDrafts(draftStore(), ana, session).also { drafts = it }.reason()
        api.setup = { setupView(listOf("reason", "plan"), kind = "language", decidesWhatFollows = listOf("reason")) }
        show()

        rule.onNodeWithText(appString(R.string.onboarding_reason_certificate)).performScrollTo().performClick()
        rule.onNode(hasSetTextAction()).performTextInput("To pass the DELE")
        rule.onNodeWithText("To pass the DELE").assertExists()
        rule.waitUntil(5_000) { saved.value == listOf("certificate", "To pass the DELE") }
        screen++

        rule.onNodeWithText("To pass the DELE").assertIsDisplayed()
        api.reply = { goalId, _ -> setupView(listOf("plan"), goalId = goalId) }
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.waitForIdle()
        assertEquals(listOf(GOAL_ID), api.answers.map { it.first })
        rule.waitUntil(5_000) { saved.value == null }
    }

    @Test
    fun aGuestsWordsSentAsTheySignInGoFromTheAccountTheyMovedInto() {
        val store = draftStore()
        val typed = SetupDrafts(store, ana, session).also { drafts = it }.reason()
        api.setup = { setupView(listOf("reason", "plan"), kind = "language", decidesWhatFollows = listOf("reason")) }
        show()
        rule.onNodeWithText(appString(R.string.onboarding_reason_certificate)).performScrollTo().performClick()
        rule.onNode(hasSetTextAction()).performTextInput("To pass the DELE")
        rule.waitUntil(5_000) { typed.value == listOf("certificate", "To pass the DELE") }
        val next =
            checkNotNull(
                rule
                    .onNodeWithText(appString(R.string.onboarding_continue))
                    .fetchSemanticsNode()
                    .config[SemanticsActions.OnClick]
                    .action,
            )

        val account = AuthenticatedSession("registered", "token-b", "local-b")
        runBlocking { store.follow { DraftsChange(next = account.accountId, moveFrom = ana.accountId) } }
        val accountDrafts = SetupDrafts(store, account, session)
        val moved = accountDrafts.reason()
        rule.waitUntil(5_000) { moved.value == listOf("certificate", "To pass the DELE") }

        api.reply = { goalId, _ -> setupView(listOf("plan"), goalId = goalId) }
        // Sent in the turn the session changes, before the screen recomposes with the account's drafts.
        rule.runOnIdle {
            session.session = account
            cache.followSession()
            drafts = accountDrafts
            next()
        }
        rule.waitUntil(5_000) { api.answers.size == 1 }
        rule.waitUntil(5_000) { moved.value == null }
    }
}

/** A weekday as the screen names it, in the locale the test runs in. */
private fun weekday(day: DayOfWeek): String = weekdayNames(appLocale()).full.getValue(day)
