package com.zoonk.android.feature.onboarding.setup

import android.os.SystemClock
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.click
import androidx.compose.ui.test.hasProgressBarRangeInfo
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performFirstLinkClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationEvent
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.catalog.FakeReadyLessonApi
import com.zoonk.android.feature.catalog.ReadyLessonStore
import com.zoonk.android.feature.catalog.ReadyLessonsKey
import com.zoonk.android.feature.catalog.readyLessons
import com.zoonk.android.feature.onboarding.EXAM_GOAL_ID
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GOAL_ID
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.planOf
import com.zoonk.android.feature.onboarding.setupView
import com.zoonk.android.feature.onboarding.syllabusOf
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.wait.TryLessons
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appLocale
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.Generation
import com.zoonk.api.models.PathOnboardingAnswerInput
import com.zoonk.api.models.PathOnboardingContentCountryPicked
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowLooper
import org.robolectric.shadows.ShadowSystemClock
import java.util.concurrent.TimeUnit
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

    private val lessonApi = FakeReadyLessonApi(lessons = emptyList())

    private val ana = AuthenticatedSession("ana", "token-a", "local-a")
    private val session = FakeSession(ana)
    private val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
    private val background = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var screen by mutableIntStateOf(0)
    private var drafts by mutableStateOf<SetupDrafts?>(null)
    private lateinit var navigator: AppNavigator

    private val spinning = hasProgressBarRangeInfo(ProgressBarRangeInfo.Indeterminate)

    private fun draftStore() =
        DraftStore(folder.newFolder(), background, debounce = Duration.ZERO).also {
            runBlocking { it.follow { DraftsChange(next = ana.accountId) } }
        }

    // Blocking the main thread to read it could deadlock with the screen's own read, which resumes there.
    private fun SetupDrafts.reason() = words(GOAL_ID, "reason").value.stateIn(background, SharingStarted.Eagerly, null)

    private fun show(
        restoration: StateRestorationTester? = null,
        tailor: Boolean = false,
    ) {
        val store = OnboardingStore(api, cache, session) { SignInResult.SignedIn }
        val plans = PlanStore(planApi, cache)
        val lessons = TryLessons(ReadyLessonStore(lessonApi, cache, session), play = {}, goalId = GOAL_ID)
        val setContent: (@Composable () -> Unit) -> Unit = restoration?.let { it::setContent } ?: rule::setContent
        setContent {
            ZoonkTheme {
                CompositionLocalProvider(LocalSetupDrafts provides drafts) {
                    key(
                        screen,
                    ) {
                        navigator = rememberAppNavigator()
                        GoalSetupScreen(
                            AppRoute.GoalSetup(GOAL_ID, tailor = tailor, personalize = true),
                            store,
                            plans,
                            navigator,
                            tries = lessons,
                        )
                    }
                }
            }
        }
    }

    private fun openSavedCountry(kind: String) {
        val view =
            setupView(
                listOf("level", "plan"),
                kind = kind,
                details = """{"answered":["contentCountry"]}""",
                decidesWhatFollows = if (kind == "exam") listOf("contentCountry") else emptyList(),
            )
        api.setup = { view.copy(contentCountry = view.contentCountry.copy(picked = PathOnboardingContentCountryPicked("BR", "Brazil"))) }
        api.reply = { _, answer ->
            val code = (answer as PathOnboardingAnswerInput.PathOnboardingAnswerInputContentCountryValue).value.country
            view.copy(
                contentCountry = view.contentCountry.copy(picked = code?.let { PathOnboardingContentCountryPicked(it, "United States") }),
            )
        }
        show()
        rule.runOnIdle {
            navigator.open(AppRoute.StartGoal())
            navigator.open(AppRoute.GoalSetup(GOAL_ID, personalize = true))
        }
        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()
        rule.onNodeWithText("Brazil").assertIsSelected()
    }

    @Test
    fun aStudyCountryFromTheFullListCanChangeAndComesBackWhileSaving() {
        val save = CompletableDeferred<Unit>()
        api.answerGate = save
        openSavedCountry("learn")
        rule.onNodeWithText("United States").performClick()
        rule.onNodeWithText("United States").assertIsSelected()
        rule.runOnIdle { assertEquals(0, api.answers.size) }
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()
        rule.onNodeWithText("United States").assertIsSelected()
        save.complete(Unit)
        rule.waitForIdle()
        val sent = api.answers.single().second as PathOnboardingAnswerInput.PathOnboardingAnswerInputContentCountryValue
        assertEquals("US", sent.value.country)
    }

    @Test
    fun skippingWhileAnotherCountryIsSavedClearsTheSelectionOnBack() {
        val save = CompletableDeferred<Unit>()
        api.answerGate = save
        openSavedCountry("learn")
        rule.onNodeWithText(appString(R.string.onboarding_skip)).performClick()
        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()
        rule.onNodeWithText("Brazil").assertDoesNotExist()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).assertIsNotEnabled()
        save.complete(Unit)
        rule.waitForIdle()
        val sent = api.answers.single().second as PathOnboardingAnswerInput.PathOnboardingAnswerInputContentCountryValue
        assertEquals(null, sent.value.country)
    }

    @Test
    fun anExamCountryCanChangeAndHoldsBackUntilSavedThenReturnsToTheCard() {
        val save = CompletableDeferred<Unit>()
        api.answerGate = save
        openSavedCountry("exam")
        rule.onNodeWithText("United States").performClick()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.onNodeWithText("United States").assertIsNotEnabled()
        rule.onNodeWithText(appString(R.string.onboarding_country_other)).assertIsNotEnabled()
        rule.onNodeWithText(appString(R.string.onboarding_skip)).assertIsNotEnabled()
        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).assertIsNotEnabled()

        save.complete(Unit)
        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()
        rule.onNodeWithText("United States").assertIsSelected()
        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()
        rule.runOnIdle { assertEquals(AppRoute.StartGoal(), navigator.currentRoute) }
        val sent = api.answers.single().second as PathOnboardingAnswerInput.PathOnboardingAnswerInputContentCountryValue
        assertEquals("US", sent.value.country)
    }

    @Test
    fun skippingOneFollowUpKeepsTheOtherUnderItsOwnQuestionOnBack() {
        val save = CompletableDeferred<Unit>()
        api.answerGate = save
        val questions = listOf("Which instrument do you play?", "What music do you want to play?")
        api.setup = { setupView(listOf("followUps", "level", "plan")).copy(followUps = questions) }
        api.reply = { _, _ -> setupView(listOf("level", "plan")).copy(followUps = questions) }
        // The dashes show only while the learner tailors the plan.
        show(tailor = true)

        val back = rule.onNodeWithContentDescription(appString(R.string.navigation_back))
        val next = rule.onNodeWithText(appString(R.string.onboarding_continue))
        rule.onNodeWithContentDescription(appString(R.string.steps_progress, 1, 4)).assertIsDisplayed()
        rule.onNodeWithContentDescription(questions.first()).performTextInput("Flute")
        next.performClick()
        next.assertIsNotEnabled()
        rule.onNodeWithContentDescription(appString(R.string.steps_progress, 2, 4)).assertIsDisplayed()
        rule.onNodeWithContentDescription(questions.last()).performTextInput("Jazz")
        back.performClick()
        rule.onNode(hasSetTextAction() and hasText("Flute")).assertIsDisplayed()
        rule.runOnIdle { assertEquals(0, api.answers.size) }

        rule.onNodeWithText(appString(R.string.onboarding_skip)).performClick()
        rule.onNodeWithContentDescription(appString(R.string.steps_progress, 2, 4)).assertIsDisplayed()
        rule.onNode(hasSetTextAction() and hasText("Jazz")).assertIsDisplayed()
        next.assertIsEnabled().performSemanticsAction(SemanticsActions.OnClick)
        rule.waitUntil(5_000) { api.answers.size == 1 }
        rule.onNodeWithText(appString(R.string.onboarding_level_title)).assertIsDisplayed()
        rule.onNodeWithContentDescription(appString(R.string.steps_progress, 3, 4)).assertIsDisplayed()
        val sent = api.answers.single().second as PathOnboardingAnswerInput.PathOnboardingAnswerInputFollowUpsValue
        assertEquals(listOf(null, "Jazz"), sent.value.answers)
        save.complete(Unit)
        rule.waitForIdle()

        back.performClick()
        rule.onNodeWithContentDescription(appString(R.string.steps_progress, 2, 4)).assertIsDisplayed()
        rule.onNode(hasSetTextAction() and hasText("Jazz")).assertIsDisplayed()
        back.performClick()
        next.assertIsNotEnabled()
        rule.onNodeWithContentDescription(appString(R.string.steps_progress, 1, 4)).assertIsDisplayed()
        rule.onNodeWithContentDescription(questions.first()).assertIsDisplayed()
    }

    @Test
    fun backReopensASavedPurposeWithItsPick() {
        api.setup = { setupView(listOf("purpose", "level", "plan")) }
        api.reply = { _, _ -> setupView(listOf("level", "plan")) }
        show()

        rule.onNodeWithText(appString(R.string.onboarding_purpose_deep)).performScrollTo().performClick()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.onNodeWithText(appString(R.string.onboarding_level_title)).assertIsDisplayed()
        rule.runOnIdle { assertEquals(1, api.answers.size) }
        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()

        rule.onNodeWithText(appString(R.string.onboarding_purpose_deep)).assertIsSelected()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).assertIsEnabled()
    }

    @Test
    fun wordsTypedUnderSomethingElseReopenAsTypedThoughTheyNameAReason() {
        api.setup = {
            setupView(
                listOf("level", "plan"),
                kind = "language",
                details = """{"answered":["reason"],"reason":"work","reasonChoice":"other"}""",
            )
        }
        show()

        rule.onNodeWithText(appString(R.string.onboarding_level_title)).assertIsDisplayed()
        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()

        rule.onNodeWithText(appString(R.string.onboarding_purpose_other)).assertIsSelected()
        rule.onNode(hasSetTextAction() and hasText("work")).assertIsDisplayed()
    }

    @Test
    fun finishLaterWaitsForBothQueuedAnswers() {
        val first = CompletableDeferred<Unit>()
        val second = CompletableDeferred<Unit>()
        queueTwoAnswers(first, second)

        rule.onNodeWithContentDescription(appString(R.string.onboarding_more)).performClick()
        rule.onNodeWithText(appString(R.string.onboarding_finish_later)).performClick()
        rule.runOnIdle { assertEquals(AppRoute.GoalSetup(GOAL_ID, personalize = true), navigator.currentRoute) }
        rule.onNodeWithText(appString(R.string.onboarding_finish_later)).assertIsNotEnabled()

        first.complete(Unit)
        rule.runOnIdle {
            assertEquals(2, api.answers.size)
            assertEquals(AppRoute.GoalSetup(GOAL_ID, personalize = true), navigator.currentRoute)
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

        repeat(2) { rule.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick() }
        rule.onNodeWithContentDescription(appString(R.string.task_leave)).performClick()
        rule.runOnIdle { assertEquals(AppRoute.GoalSetup(GOAL_ID, personalize = true), navigator.currentRoute) }
        rule.onNodeWithContentDescription(appString(R.string.task_leave)).assertIsNotEnabled()

        first.complete(Unit)
        second.complete(Unit)
        rule.onNodeWithText(appString(R.string.player_not_saved), substring = true).assertIsDisplayed()
        rule.runOnIdle { assertEquals(AppRoute.GoalSetup(GOAL_ID, personalize = true), navigator.currentRoute) }

        rule.runOnIdle { fails = false }
        rule.onNodeWithText(appString(R.string.practice_try_again), substring = true).performFirstLinkClick()
        rule.runOnIdle {
            assertEquals(3, api.answers.size)
            assertEquals(AppRoute.GoalSetup(GOAL_ID, personalize = true), navigator.currentRoute)
        }

        rule.onNodeWithContentDescription(appString(R.string.task_leave)).performClick()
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
            if (answer is PathOnboardingAnswerInput.PathOnboardingAnswerInputPurposeValue) {
                api.answerGate = second
                setupView(listOf("level", "buddy", "plan"))
            } else {
                onSecond()
                setupView(listOf("buddy", "plan"))
            }
        }
        show()
        rule.runOnIdle { navigator.open(AppRoute.GoalSetup(GOAL_ID, personalize = true)) }

        rule.onNodeWithText(appString(R.string.onboarding_purpose_overview)).performScrollTo().performClick()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.mainClock.advanceTimeBy(500)
        rule.onNodeWithText(appString(R.string.onboarding_level_none)).performScrollTo().performClick()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.onNodeWithText(appString(R.string.onboarding_buddy_title)).assertExists()
        rule.runOnIdle { assertEquals(1, api.answers.size) }
    }

    private fun openExamReason(): CompletableDeferred<Unit> {
        val save = CompletableDeferred<Unit>()
        api.answerGate = save
        api.setup = { setupView(listOf("reason", "plan"), kind = "language", decidesWhatFollows = listOf("reason")) }
        api.reply = { _, _ -> setupView(listOf("targetDate", "plan"), goalId = EXAM_GOAL_ID, kind = "exam") }
        api.generationId = { goalId -> "run-of-$goalId".takeIf { goalId == GOAL_ID } }
        show()

        rule.onNodeWithText(appString(R.string.onboarding_reason_title)).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.onboarding_reason_certificate)).performScrollTo().performClick()
        return save
    }

    private fun tapUnknownExamDate() {
        api.reply = { goalId, _ -> setupView(listOf("plan"), goalId = goalId) }
        val unknown = hasText(appString(R.string.onboarding_date_not_booked)) or hasText(appString(R.string.onboarding_date_dont_know))
        rule.onNode(unknown).performTouchInput { click() }
    }

    @Test
    fun keyboardDoneSendsOneNamedExamAndLeavesTheNextQuestionReadyForATap() {
        val save = openExamReason()
        rule.onNode(hasSetTextAction()).performScrollTo().performClick()
        rule.onNode(hasSetTextAction()).performImeAction()
        rule.runOnIdle { assertEquals(0, api.answers.size) }
        rule.onNode(hasSetTextAction()).performTextInput("DELE B2 in May")
        rule.onNode(hasSetTextAction()).performImeAction()
        rule.runOnIdle { assertEquals(listOf(GOAL_ID), api.answers.map { it.first }) }
        rule.onNode(hasSetTextAction()).assertDoesNotExist()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).assertIsNotEnabled()
        save.complete(Unit)

        rule.onNodeWithText(appString(R.string.onboarding_date_title_booked)).assertIsDisplayed()
        tapUnknownExamDate()
        rule.runOnIdle { assertEquals(listOf(GOAL_ID, EXAM_GOAL_ID), api.answers.map { it.first }) }
    }

    @Test
    fun aReasonThatNamesAnExamMovesTheSetupToTheExamGoalAndItsRun() {
        val save = openExamReason()
        rule.onNode(hasSetTextAction()).performTextInput("DELE B2 in May")
        api.generationReads.clear()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performTouchInput { click() }
        rule.mainClock.advanceTimeBy(1_000)
        // Compose stamps the injected touches on its own clock. Bring Android uptime to the same instant.
        ShadowSystemClock.advanceBy(rule.mainClock.currentTime - SystemClock.uptimeMillis(), TimeUnit.MILLISECONDS)
        save.complete(Unit)

        rule.onNodeWithText(appString(R.string.onboarding_date_title_booked)).assertIsDisplayed()
        assertEquals(listOf(EXAM_GOAL_ID), api.generationReads.distinct())
        tapUnknownExamDate()
        rule.runOnIdle { assertEquals(listOf(GOAL_ID), api.answers.map { it.first }) }
        rule.mainClock.advanceTimeBy(500)
        tapUnknownExamDate()
        rule.waitForIdle()

        assertEquals(listOf(GOAL_ID, EXAM_GOAL_ID), api.answers.map { it.first })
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
    fun wordsTypedAfterBackWhileTheEarlierAnswerSavesAreKept() {
        val saved = SetupDrafts(draftStore(), ana, session).also { drafts = it }.reason()
        val save = CompletableDeferred<Unit>()
        api.answerGate = save
        api.setup = { setupView(listOf("reason", "level", "plan"), kind = "language") }
        api.reply = { _, _ -> setupView(listOf("level", "plan"), kind = "language") }
        show()
        rule.runOnIdle { navigator.open(AppRoute.GoalSetup(GOAL_ID, personalize = true)) }

        rule.onNodeWithText(appString(R.string.onboarding_reason_certificate)).performScrollTo().performClick()
        rule.onNode(hasSetTextAction()).performTextInput("DELE")
        rule.waitUntil(5_000) { saved.value == listOf("certificate", "DELE") }
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.onNodeWithText(appString(R.string.onboarding_level_title)).assertIsDisplayed()
        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()
        rule.onNode(hasSetTextAction()).performTextInput(" B2")
        rule.waitUntil(5_000) { saved.value == listOf("certificate", "DELE B2") }

        // Finish later leaves once the earlier answer saved, after its unsent words were cleared.
        rule.onNodeWithContentDescription(appString(R.string.onboarding_more)).performClick()
        rule.onNodeWithText(appString(R.string.onboarding_finish_later)).performClick()
        save.complete(Unit)
        // The disk answers on its own thread, in real time rather than on the test's clock.
        val deadline = System.currentTimeMillis() + 5_000
        while (navigator.currentRoute != AppRoute.Today && System.currentTimeMillis() < deadline) {
            ShadowLooper.idleMainLooper()
            Thread.sleep(10)
        }
        rule.runOnIdle { assertEquals(AppRoute.Today, navigator.currentRoute) }

        assertEquals(listOf("certificate", "DELE B2"), saved.value)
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

    @Test
    fun aLevelThatLeavesTheGoalWithoutItsOpeningNoLongerOffersTheRunsBeginnerLesson() {
        val beginner = "06ceb0ed-8312-897a-8da2-b9139f6c96e1"
        // The read saw it being written; the run says when it's ready.
        val writing = """{"id":"$beginner","minutes":4,"status":"writing","title":"Hello and thank you"}"""
        var current = setupView(listOf("level", "plan"), kind = "language", planReady = false, firstLesson = writing)
        api.setup = { current }
        api.generationId = { "run-1" }
        api.events =
            flow {
                emit(
                    GenerationEvent(
                        lessonId = beginner,
                        lessonTitle = "Hello and thank you",
                        lessonMinutes = 4,
                        status = "started",
                        step = "writeFirstLesson",
                    ),
                )
                emit(GenerationEvent(lessonId = beginner, status = "completed", step = "firstLessonReady"))
                awaitCancellation()
            }
        // "I know it well" leaves no opening at that level: the beginner lesson the run wrote isn't lesson 1 any more.
        api.reply = { _, _ ->
            current = setupView(listOf("reason", "plan"), kind = "language", planReady = false)
            current
        }
        show()

        rule.waitUntil(
            5_000,
        ) { rule.onAllNodesWithText(appString(R.string.onboarding_start_lesson_one)).fetchSemanticsNodes().isNotEmpty() }
        // Picking an answer gives the question its own bar back.
        rule.mainClock.advanceTimeBy(1_000)
        // Compose stamps the injected touches on its own clock. Bring Android uptime to the same instant.
        ShadowSystemClock.advanceBy(rule.mainClock.currentTime - SystemClock.uptimeMillis(), TimeUnit.MILLISECONDS)
        rule.onNodeWithText(appString(R.string.onboarding_level_advanced)).performScrollTo().performClick()
        // The pick brought Continue back in Start's place; a learner presses it once they've seen it.
        rule.mainClock.advanceTimeBy(1_000)
        ShadowSystemClock.advanceBy(rule.mainClock.currentTime - SystemClock.uptimeMillis(), TimeUnit.MILLISECONDS)
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.waitUntil(5_000) { api.answers.size == 1 }
        rule.onNodeWithText(appString(R.string.onboarding_reason_title)).assertIsDisplayed()

        rule.onNodeWithText(appString(R.string.onboarding_start_lesson_one)).assertDoesNotExist()
        rule.onNodeWithText("Hello and thank you").assertDoesNotExist()
    }

    @Test
    fun aLessonTheRunNamesBeforeTheReadHasItIsOfferedOnceTheGoalIsReadAgain() {
        val lesson = "7a0c5e1f-4b2d-4e8a-9c3f-1d2e3f4a5b6c"
        var reads = 0
        api.setup = {
            reads++
            val ready = """{"id":"$lesson","minutes":3,"status":"ready","title":"The empire divides"}"""
            setupView(listOf("level", "plan"), planReady = false, firstLesson = if (reads == 1) "null" else ready)
        }
        api.generationId = { "run-1" }
        api.events =
            flow {
                emit(
                    GenerationEvent(
                        lessonId = lesson,
                        lessonTitle = "The empire divides",
                        lessonMinutes = 3,
                        status = "started",
                        step = "writeFirstLesson",
                    ),
                )
                emit(GenerationEvent(lessonId = lesson, status = "completed", step = "firstLessonReady"))
                awaitCancellation()
            }
        show()

        rule.waitUntil(
            5_000,
        ) { rule.onAllNodesWithText(appString(R.string.onboarding_start_lesson_one)).fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithText("The empire divides").assertExists()
    }

    @Test
    fun lessonOneThatGotReadyWhileItsReadsFailedIsOfferedAfterReconnect() {
        val lesson = "7a0c5e1f-4b2d-4e8a-9c3f-1d2e3f4a5b6c"
        val writing = """{"id":"$lesson","minutes":3,"status":"writing","title":"The empire divides"}"""
        val ready = """{"id":"$lesson","minutes":3,"status":"ready","title":"The empire divides"}"""
        var reads = 0
        var reachable = false
        api.setup = {
            reads++
            if (reads > 1 && !reachable) throw ApiException(ApiError.Network)
            setupView(listOf("level", "plan"), planReady = false, firstLesson = if (reads == 1) writing else ready)
        }
        api.generationId = { "run-1" }
        // The run's stream closes before it says lesson 1 is ready.
        api.generationStatus = Generation.Status.COMPLETED
        api.events =
            flowOf(
                GenerationEvent(
                    lessonId = lesson,
                    lessonTitle = "The empire divides",
                    lessonMinutes = 3,
                    status = "started",
                    step = "writeFirstLesson",
                ),
            )
        show()
        rule.onNodeWithText(appString(R.string.wait_writing_lesson_one)).assertIsDisplayed()

        rule.mainClock.advanceTimeBy(POLL_MILLIS * 3)
        rule.onNodeWithText(appString(R.string.generation_connection_lost)).assertIsDisplayed()

        reachable = true
        rule.onNodeWithText(appString(R.string.generation_reconnect)).performClick()
        rule.mainClock.advanceTimeBy(POLL_MILLIS)

        rule.onNodeWithText(appString(R.string.onboarding_start_lesson_one)).assertExists()
        rule.onNodeWithText("The empire divides").assertExists()
    }

    @Test
    fun aGoalWhoseReadNamesNoLessonYetIsReadAgainUntilLessonOneIsReady() {
        val lesson = "7a0c5e1f-4b2d-4e8a-9c3f-1d2e3f4a5b6c"
        var current = setupView(listOf("level", "plan"), planReady = false)
        api.setup = { current }
        api.generationId = { "run-1" }
        api.generationStatus = Generation.Status.COMPLETED
        api.events = flowOf()
        show()
        rule.onNodeWithText(appString(R.string.wait_getting_lesson_one_ready)).assertIsDisplayed()

        current =
            setupView(
                listOf("level", "plan"),
                planReady = false,
                firstLesson = """{"id":"$lesson","minutes":3,"status":"ready","title":"The empire divides"}""",
            )
        rule.mainClock.advanceTimeBy(POLL_MILLIS)

        rule.onNodeWithText(appString(R.string.onboarding_start_lesson_one)).assertExists()

        // Lesson 1 counts for this goal's setup, whichever goal is active.
        rule.mainClock.advanceTimeBy(1_000)
        ShadowSystemClock.advanceBy(rule.mainClock.currentTime - SystemClock.uptimeMillis(), TimeUnit.MILLISECONDS)
        rule.onNodeWithText(appString(R.string.onboarding_start_lesson_one)).performClick()
        rule.runOnIdle { assertEquals(AppRoute.Lesson(lesson, goalId = GOAL_ID), navigator.currentRoute) }
    }

    @Test
    fun comingBackFromLessonOneOpensThePlanNotTheQuestionKeptBeforeIt() {
        var current = setupView(listOf("level", "plan"))
        api.setup = { current }
        show()
        rule.onNodeWithText(appString(R.string.onboarding_level_title)).assertIsDisplayed()

        // Lesson 1, opened over the wait, ends on "See plan": the server lists the plan alone now.
        val done = """{"id":"7a0c5e1f-4b2d-4e8a-9c3f-1d2e3f4a5b6c","minutes":3,"status":"done","title":"The empire divides"}"""
        current = setupView(listOf("plan"), firstLesson = done)
        rule.runOnIdle { cache.invalidate(setOf(DataDomain.Goals)) }

        rule.waitUntil(5_000) { rule.onAllNodesWithText(appString(R.string.onboarding_level_title)).fetchSemanticsNodes().isEmpty() }
        rule.onNodeWithText(appString(R.string.wait_plan_ready)).assertIsDisplayed()
    }

    @Test
    fun aWaitOffersTheLessonsTheServerListsForItsGoal() {
        val lesson = "7a0c5e1f-4b2d-4e8a-9c3f-1d2e3f4a5b6c"
        val ownCourse = readyLessons().last()
        lessonApi.lessons = readyLessons() - ownCourse
        api.setup = {
            setupView(
                listOf("plan"),
                planReady = false,
                firstLesson = """{"id":"$lesson","minutes":3,"status":"writing","title":"The empire divides"}""",
            )
        }
        show()
        rule.onNodeWithText(appString(R.string.wait_play_lesson_now)).performClick()

        rule.onNodeWithText("Serbian").assertIsDisplayed()
        rule.onNodeWithText("English Listening").assertIsDisplayed()
        rule.onAllNodesWithText(ownCourse.course.title).assertCountEquals(0)
        assertEquals(listOf(ReadyLessonsKey(appLocale().language, goalId = GOAL_ID)), lessonApi.asked.distinct())
    }

    @Test
    fun aQuestionWaitWithTheirPlanDoneStillSaysWhenLessonOnesReadsFail() {
        lessonOneReadsFailThenItsReady(listOf("level", "plan"), planReady = true)
        show()
        rule.onNodeWithText(appString(R.string.wait_writing_lesson_one)).assertIsDisplayed()

        reconnectsToLessonOne()
    }

    @Test
    fun thePlansWaitSaysWhenLessonOnesReadsFailThoughItsPlanCameIn() {
        planApi.shownPlan = planOf(ready = false)
        lessonOneReadsFailThenItsReady(listOf("plan"), planReady = false)
        show()
        rule.waitUntil(
            5_000,
        ) { rule.onAllNodesWithText(appString(R.string.wait_getting_lesson_one_ready)).fetchSemanticsNodes().isNotEmpty() }
        planApi.shownPlan = planOf()

        reconnectsToLessonOne()
    }

    /** Lesson 1's run ends without saying it's ready; the goal's reads after the first fail until [reachable]. */
    private var reachable = false

    private fun lessonOneReadsFailThenItsReady(
        steps: List<String>,
        planReady: Boolean,
    ) {
        val lesson = "7a0c5e1f-4b2d-4e8a-9c3f-1d2e3f4a5b6c"
        val writing = """{"id":"$lesson","minutes":3,"status":"writing","title":"The empire divides"}"""
        val ready = """{"id":"$lesson","minutes":3,"status":"ready","title":"The empire divides"}"""
        var reads = 0
        api.setup = {
            reads++
            if (reads > 1 && !reachable) throw ApiException(ApiError.Network)
            setupView(steps, planReady = planReady || reads > 1, firstLesson = if (reads == 1) writing else ready)
        }
        api.generationId = { "run-1" }
        api.generationStatus = Generation.Status.COMPLETED
        api.events =
            flowOf(
                GenerationEvent(
                    lessonId = lesson,
                    lessonTitle = "The empire divides",
                    lessonMinutes = 3,
                    status = "started",
                    step = "writeFirstLesson",
                ),
            )
    }

    private fun reconnectsToLessonOne() {
        rule.mainClock.advanceTimeBy(POLL_MILLIS * 3)
        rule.onNodeWithText(appString(R.string.generation_connection_lost)).assertIsDisplayed()

        reachable = true
        rule.onNodeWithText(appString(R.string.generation_reconnect)).performClick()
        rule.mainClock.advanceTimeBy(POLL_MILLIS)

        rule.onNodeWithText(appString(R.string.onboarding_start_lesson_one)).assertExists()
    }

    private companion object {
        const val POLL_MILLIS = 3_500L
    }
}
