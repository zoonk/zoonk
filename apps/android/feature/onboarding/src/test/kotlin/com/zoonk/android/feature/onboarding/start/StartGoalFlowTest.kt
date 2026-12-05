package com.zoonk.android.feature.onboarding.start

import androidx.activity.OnBackPressedDispatcher
import androidx.activity.compose.LocalOnBackPressedDispatcherOwner
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.lifecycle.HasDefaultViewModelProviderFactory
import androidx.lifecycle.SavedStateViewModelFactory
import androidx.lifecycle.VIEW_MODEL_STORE_OWNER_KEY
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.ViewModelStore
import androidx.lifecycle.ViewModelStoreOwner
import androidx.lifecycle.viewmodel.CreationExtras
import androidx.lifecycle.viewmodel.MutableCreationExtras
import androidx.lifecycle.viewmodel.compose.LocalViewModelStoreOwner
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.onboarding.AttachedSource
import com.zoonk.android.feature.onboarding.DRAFT_ID
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GOAL_ID
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.UPLOAD_ID
import com.zoonk.android.feature.onboarding.draftSource
import com.zoonk.android.feature.onboarding.failedDraft
import com.zoonk.android.feature.onboarding.goalsUnderstanding
import com.zoonk.android.feature.onboarding.noAllowance
import com.zoonk.android.feature.onboarding.readingDraft
import com.zoonk.android.feature.onboarding.understoodDraft
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.GoalUnderstandingInput
import com.zoonk.api.models.OnboardingDraft
import com.zoonk.api.models.SourceReadStatus
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.util.UUID

private const val READ_CHECK_MS = 3_000L

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class StartGoalFlowTest {
    @get:Rule
    val rule: ComposeContentTestRule = createComposeRule()

    private val api = FakeOnboardingApi()
    private lateinit var store: OnboardingStore
    private lateinit var cache: AppCache
    private val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
    private var sessionKey by mutableStateOf<String?>("local-a")
    private var hasAccount by mutableStateOf(true)

    private lateinit var navigator: AppNavigator
    private lateinit var backDispatcher: OnBackPressedDispatcher

    /** Owns the screen's view model, as its back stack entry does: null while the learner is elsewhere. */
    private var owner by mutableStateOf<ViewModelStoreOwner?>(entry())

    /** The activity's extras, which give each entry's view model its saved state. */
    private lateinit var hostExtras: CreationExtras

    private fun entry(): ViewModelStoreOwner = Entry { hostExtras }

    private class Entry(
        private val host: () -> CreationExtras,
    ) : ViewModelStoreOwner,
        HasDefaultViewModelProviderFactory {
        override val viewModelStore = ViewModelStore()
        override val defaultViewModelProviderFactory get() = SavedStateViewModelFactory()
        override val defaultViewModelCreationExtras
            get() = MutableCreationExtras(host()).apply { set(VIEW_MODEL_STORE_OWNER_KEY, this@Entry) }
    }

    /** The learner leaves the screen, which clears its view model, and opens the same link again. */
    private fun leaveAndOpenAgain() {
        val left = requireNotNull(owner)
        owner = null
        rule.waitForIdle()
        rule.runOnUiThread { left.viewModelStore.clear() }
        owner = entry()
    }

    private fun show(route: AppRoute.StartGoal = AppRoute.StartGoal()) {
        cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        store = OnboardingStore(api, cache, session) { SignInResult.SignedIn }
        rule.setContent {
            backDispatcher = requireNotNull(LocalOnBackPressedDispatcherOwner.current).onBackPressedDispatcher
            hostExtras = (LocalViewModelStoreOwner.current as HasDefaultViewModelProviderFactory).defaultViewModelCreationExtras
            ZoonkTheme {
                val appNavigator = rememberAppNavigator().also { navigator = it }
                owner?.let {
                    CompositionLocalProvider(LocalViewModelStoreOwner provides it) {
                        StartGoalScreen(
                            route,
                            store,
                            cache.noAllowance(),
                            sessionKey = sessionKey,
                            canAttach = sessionKey != null && hasAccount,
                            appNavigator,
                        )
                    }
                }
            }
        }
    }

    private fun sendGoal(words: String) {
        rule.onNode(hasSetTextAction()).performTextInput(words)
        rule.onNodeWithText(appString(R.string.onboarding_course_build)).performClick()
    }

    @Test
    fun aDraftFromALinkIsOnlyReadNeverSent() {
        api.draft = readingDraft()
        show(AppRoute.StartGoal(draftId = DRAFT_ID))

        rule.onNodeWithText(appString(R.string.onboarding_understanding_title)).assertIsDisplayed()
        rule.onNodeWithText("pass the bar exam").assertIsDisplayed()
        assertTrue(api.understandCalls.isEmpty())
    }

    @Test
    fun aReopenedCardShowsItsMaterialAndSendsItAgainAfterEditing() {
        val source = draftSource("Cell cycle notes", id = UUID.fromString("3f9d2c1e-3b4a-4c5d-8e6f-7a8b9c0d1e2f"))
        api.draft =
            understoodDraft(prompt = "test on Friday").copy(
                materialIntent = OnboardingDraft.MaterialIntent.EXAM,
                sources = listOf(source),
            )
        show(AppRoute.StartGoal(draftId = DRAFT_ID))

        rule.onNodeWithText(appString(R.string.onboarding_row_material)).assertExists()
        rule.onNodeWithText(source.title).assertExists()
        rule.runOnUiThread { backDispatcher.onBackPressed() }
        rule.onNodeWithText(source.title).assertExists()
        rule.onNodeWithText(appString(R.string.onboarding_course_build)).performClick()
        rule.waitForIdle()

        val sent = api.understandCalls.single()
        assertEquals("test on Friday", sent.goal)
        assertEquals(listOf(source.id), sent.sourceIds)
        assertEquals(GoalUnderstandingInput.MaterialIntent.EXAM, sent.materialIntent)
    }

    @Test
    fun aPhotoWithNothingReadableLeavesTheCardButGoesWithTheGoalAgain() {
        val notes = draftSource("Cell cycle notes")
        val photo = draftSource("IMG_2041.jpg", SourceReadStatus.UNREADABLE)
        api.draft =
            understoodDraft(prompt = "test tomorrow").copy(
                materialIntent = OnboardingDraft.MaterialIntent.EXAM,
                sources = listOf(notes, photo),
            )
        show(AppRoute.StartGoal(draftId = DRAFT_ID))

        rule.onNodeWithText(notes.title).assertExists()
        rule.onNodeWithText(photo.title).assertDoesNotExist()
        rule.onNodeWithText(appString(R.string.onboarding_row_material_unread_one_note, "IMG_2041.jpg")).assertExists()
        rule.runOnUiThread { backDispatcher.onBackPressed() }
        rule.onNodeWithText(appString(R.string.onboarding_material_unread_one, "IMG_2041.jpg")).assertExists()
        rule.onNodeWithText(appString(R.string.onboarding_course_build)).performClick()
        rule.waitForIdle()

        val sent = api.understandCalls.single()
        assertEquals(listOf(notes.id, photo.id), sent.sourceIds)
        assertEquals(GoalUnderstandingInput.MaterialIntent.EXAM, sent.materialIntent)
    }

    @Test
    fun aPhotoBeingReadIsAskedAboutUntilItsReadingEnds() {
        api.readStatuses = listOf("reading", "reading", "unreadable")
        val photo = AttachedSource(UUID.randomUUID().toString(), "IMG_2041.jpg", SourceReadStatus.READING)
        show()
        rule.runOnUiThread {
            val vm = ViewModelProvider(requireNotNull(owner))[StartGoalViewModel::class.java]
            vm.setAttached(listOf(photo))
            vm.setIntent(MaterialIntent.Exam)
        }
        rule.waitForIdle()

        rule.onNode(hasStateDescription(appString(R.string.onboarding_material_reading_state))).assertExists()
        rule.onNodeWithText(appString(R.string.onboarding_course_build)).assertIsEnabled()
        rule.mainClock.advanceTimeBy(READ_CHECK_MS)
        rule.waitForIdle()

        rule.onNode(hasStateDescription(appString(R.string.onboarding_material_reading_state))).assertDoesNotExist()
        rule.onNode(hasStateDescription(appString(R.string.onboarding_material_unreadable_state))).assertExists()
        rule.onNodeWithText(appString(R.string.onboarding_material_unread_one, "IMG_2041.jpg")).assertExists()
        rule.mainClock.advanceTimeBy(READ_CHECK_MS * 2)
        rule.waitForIdle()
        assertEquals(listOf(photo.id, photo.id), api.sourceReads)
    }

    @Test
    fun aGoalSentWhileMaterialIsBeingAddedWaitsAndGoesWithIt() {
        api.attachGate = CompletableDeferred()
        show()
        rule.onNode(hasSetTextAction()).performTextInput("test on Friday")
        addText()

        rule.onNodeWithText(appString(R.string.onboarding_course_build)).performClick()
        rule.waitForIdle()
        assertTrue(api.understandCalls.isEmpty())

        api.attachGate?.complete(Unit)
        rule.waitForIdle()

        val sent = api.understandCalls.single()
        assertEquals("test on Friday", sent.goal)
        assertEquals(listOf(UUID.fromString(UPLOAD_ID)), sent.sourceIds)
    }

    @Test
    fun aGoalSentWhileMaterialIsBeingAddedIsNotSentWhenTheLearnerComesBackAfterLeaving() {
        api.attachGate = CompletableDeferred()
        show()
        rule.onNode(hasSetTextAction()).performTextInput("test on Friday")
        addText()
        rule.onNodeWithText(appString(R.string.onboarding_course_build)).performClick()
        rule.waitForIdle()

        val left = requireNotNull(owner)
        owner = null
        rule.waitForIdle()
        api.attachGate?.complete(Unit)
        rule.waitForIdle()
        owner = left
        rule.waitForIdle()

        assertTrue(api.understandCalls.isEmpty())
        rule.onNodeWithText("test on Friday").assertExists()
        rule.onNodeWithText(appString(R.string.onboarding_course_build)).assertIsEnabled()
    }

    @Test
    fun aGoalSentWhileMaterialFailsToBeAddedStaysToShowWhy() {
        api.attachGate = CompletableDeferred()
        api.attachFailure = ApiException(ApiError.Unavailable)
        show()
        rule.onNode(hasSetTextAction()).performTextInput("test on Friday")
        addText()

        rule.onNodeWithText(appString(R.string.onboarding_course_build)).performClick()
        api.attachGate?.complete(Unit)
        rule.waitForIdle()

        assertTrue(api.understandCalls.isEmpty())
        rule.onNodeWithText(appString(R.string.onboarding_attach_failed)).assertExists()
        rule.onNodeWithText("test on Friday").assertExists()
    }

    private fun addText() {
        rule.onNodeWithContentDescription(appString(R.string.onboarding_study_material)).performClick()
        rule.onNodeWithText(appString(R.string.onboarding_paste_text)).performClick()
        rule.onAllNodes(hasSetTextAction())[1].performTextInput("Mitosis has four phases.")
        rule.onNodeWithText(appString(R.string.onboarding_add_text)).performClick()
        rule.waitForIdle()
    }

    private fun hasStateDescription(state: String) = SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, state)

    @Test
    fun fiveSourcesLeaveNoRoomForMoreMaterial() {
        val sources = (1..5).map { draftSource("Chapter $it") }
        api.draft = understoodDraft(prompt = "test on Friday").copy(sources = sources)
        show(AppRoute.StartGoal(draftId = DRAFT_ID))

        rule.runOnUiThread { backDispatcher.onBackPressed() }
        rule.onNodeWithContentDescription(appString(R.string.onboarding_study_material)).assertIsNotEnabled()
        rule.onNodeWithContentDescription(appString(R.string.onboarding_remove_material, "Chapter 5")).performClick()
        rule.onNodeWithContentDescription(appString(R.string.onboarding_study_material)).assertIsEnabled()
    }

    @Test
    fun anotherLearnerSeesNoneOfThePreviousOnesWork() {
        show()
        sendGoal("pass the bar exam")
        rule.onNodeWithText(appString(R.string.onboarding_understood_title)).assertIsDisplayed()

        sessionKey = "local-b"

        rule.onNodeWithText(appString(R.string.onboarding_start_title)).assertIsDisplayed()
        rule.onNodeWithText("pass the bar exam").assertDoesNotExist()
    }

    @Test
    fun aGuestWhoSignsUpFromTheCardComesBackToItWithTheAccountsRoom() {
        fun card(left: Int) = understoodDraft(understanding = twoGoals(), activeGoalsLeft = left)
        hasAccount = false
        api.draft = card(left = 1)
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        rule.onNodeWithText(appString(R.string.onboarding_create_account)).assertIsDisplayed()

        api.draft = card(left = 2)
        session.session = AuthenticatedSession("bia", "token-b", "local-b")
        cache.followSession()
        sessionKey = "local-b"
        hasAccount = true

        rule.onNodeWithText(appString(R.string.onboarding_create_account)).assertDoesNotExist()
        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).performClick()
        rule.waitForIdle()
        assertEquals(
            listOf(listOf("Pass the bar exam", "Learn statistics")),
            api.created.map { input -> input.goals.map { it.title } },
        )
    }

    @Test
    fun leavingADraftTakesBackWhatItsTapAllowed() {
        api.understood = { readingDraft(prompt = it) }
        show()
        sendGoal("how does inflation work")
        assertTrue(store.wasSentHere(DRAFT_ID))

        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()

        rule.onNodeWithText(appString(R.string.onboarding_start_title)).assertIsDisplayed()
        assertFalse(store.wasSentHere(DRAFT_ID))
    }

    @Test
    fun backWaitsWhileTheGoalIsBeingMade() {
        api.draft = understoodDraft()
        val create = CompletableDeferred<Unit>()
        api.createGate = create
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).performClick()

        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).assertIsNotEnabled()
        rule.runOnUiThread { backDispatcher.onBackPressed() }
        rule.onNodeWithText(appString(R.string.onboarding_start_title)).assertDoesNotExist()
        create.complete(Unit)
        rule.waitForIdle()

        assertEquals(1, api.created.size)
        assertEquals(AppRoute.GoalSetup(GOAL_ID), navigator.currentRoute)
    }

    @Test
    fun aCardOpenedAgainWhileItsCreateWasOutSendsNoCreateBeforeItsDraftIsReadAgain() {
        api.draft = understoodDraft()
        api.createGate = CompletableDeferred()
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).performClick()
        rule.waitForIdle()

        api.draftGate = CompletableDeferred()
        leaveAndOpenAgain()
        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).performClick()
        rule.waitForIdle()

        assertEquals(1, api.created.size)
    }

    @Test
    fun aDraftReadAgainThatNamesTheGoalOpensItsSetupWithOneCreateSent() {
        api.draft = understoodDraft()
        api.createGate = CompletableDeferred()
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).performClick()
        rule.waitForIdle()

        val read = CompletableDeferred<Unit>()
        api.draftGate = read
        leaveAndOpenAgain()
        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).performClick()
        api.draft = understoodDraft().copy(goalId = java.util.UUID.fromString(GOAL_ID))
        read.complete(Unit)
        rule.waitForIdle()

        assertEquals(AppRoute.GoalSetup(GOAL_ID), navigator.currentRoute)
        assertEquals(1, api.created.size)
    }

    @Test
    fun aCreateThatGotNoAnswerReadsTheDraftAgainBeforeTheNextTapCreates() {
        api.draft = understoodDraft()
        api.refusal = ApiException(ApiError.Network)
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        rule.waitForIdle()
        val readsBefore = api.drafts.size
        val read = CompletableDeferred<Unit>()
        api.draftGate = read
        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).performClick()
        rule.waitForIdle()

        api.refusal = null
        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).performClick()
        rule.waitForIdle()

        assertEquals(readsBefore + 1, api.drafts.size)
        assertEquals(1, api.created.size)
        read.complete(Unit)
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).performClick()
        rule.waitForIdle()
        assertEquals(2, api.created.size)
    }

    @Test
    fun aDraftReadAgainThatFailsOffersTheReadAgainNotTheCreate() {
        api.draft = understoodDraft()
        api.createGate = CompletableDeferred()
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).performClick()
        rule.waitForIdle()

        api.draftFailure = ApiException(ApiError.Network)
        leaveAndOpenAgain()
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).assertDoesNotExist()

        api.draftFailure = null
        rule.onNodeWithText(appString(R.string.generation_try_again)).performClick()
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).performClick()
        rule.waitForIdle()
        assertEquals(2, api.created.size)
    }

    @Test
    fun aRefusedCreateGivesBackItsUse() {
        api.draft = understoodDraft()
        api.refusal = ApiException(ApiError.Network)
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).performClick()
        rule.waitForIdle()

        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).assertIsEnabled()
        rule.runOnUiThread { backDispatcher.onBackPressed() }
        rule.onNodeWithText(appString(R.string.onboarding_start_title)).assertIsDisplayed()
    }

    @Test
    fun aDraftWhoseGoalWasCreatedOpensItsSetupInsteadOfCreatingItAgain() {
        api.draft = understoodDraft().copy(goalId = java.util.UUID.fromString(GOAL_ID))
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        rule.waitForIdle()

        assertEquals(AppRoute.GoalSetup(GOAL_ID), navigator.currentRoute)
        assertTrue(api.created.isEmpty())
    }

    @Test
    fun aReadIsStartedAgainOnceHoweverOftenTryAgainIsTapped() {
        api.draft = failedDraft()
        api.readAgainGate = CompletableDeferred()
        show(AppRoute.StartGoal(draftId = DRAFT_ID))

        rule.onNodeWithText(appString(R.string.generation_try_again)).performClick()
        rule.onNodeWithText(appString(R.string.generation_try_again)).assertDoesNotExist()
        api.readAgainGate?.complete(Unit)
        rule.waitForIdle()

        assertEquals(1, api.readsAgain)
    }

    @Test
    fun aRefusalForTheGoalsFollowedHoldsUntilARereadDraftHasRoom() {
        fun card(left: Int) = understoodDraft(understanding = twoGoals(), activeGoalsLeft = left)
        api.draft = card(left = 1)
        show(AppRoute.StartGoal(draftId = DRAFT_ID))

        api.refusal = ApiException(ApiError.Unavailable, "GOAL_LIMIT_REACHED", status = 429, details = activeGoalsLimit())
        api.draft = card(left = 0)
        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).performClick()

        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).assertDoesNotExist()
        rule.onNodeWithText(appString(R.string.subscription_subscribe)).assertIsDisplayed()
        assertEquals(listOf(listOf("Pass the bar exam")), api.created.map { input -> input.goals.map { it.title } })

        api.refusal = null
        api.draft = card(left = 1)
        cache.invalidate(setOf(DataDomain.Goals))

        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).assertIsDisplayed()
    }

    /** A newer tap's result replaces the older one's: joining the waitlist after a refusal shows only that it worked. */
    @Test
    fun joiningTheWaitlistAfterARefusalLeavesOnlyItsConfirmation() {
        fun card(left: Int) = understoodDraft(understanding = """{"status":"instrument","instrument":"guitar"}""", activeGoalsLeft = left)
        api.draft = card(left = 1)
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        api.draft = card(left = 0)
        api.refusal = ApiException(ApiError.Unavailable, "GOAL_LIMIT_REACHED", status = 429, details = activeGoalsLimit())
        rule.onNodeWithText(appString(R.string.onboarding_start_musicianship)).performClick()
        rule.onNodeWithText(appString(R.string.onboarding_goals_at_once_title)).assertIsDisplayed()

        rule.onNodeWithText(appString(R.string.onboarding_join_waitlist)).performClick()
        rule.waitForIdle()

        rule.onNodeWithText(appString(R.string.onboarding_waitlist_joined)).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.onboarding_goals_at_once_title)).assertDoesNotExist()
    }

    /** Joining is done once it worked: a refused goal after it clears only the goal's own feedback. */
    @Test
    fun aJoinedWaitlistSurvivesARefusedMusicianshipGoal() {
        api.draft = understoodDraft(understanding = """{"status":"instrument","instrument":"guitar"}""", activeGoalsLeft = 1)
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        rule.onNodeWithText(appString(R.string.onboarding_join_waitlist)).performClick()
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.onboarding_join_waitlist)).assertIsNotEnabled()

        api.refusal = ApiException(ApiError.Unavailable, "GOAL_LIMIT_REACHED", status = 429, details = activeGoalsLimit())
        rule.onNodeWithText(appString(R.string.onboarding_start_musicianship)).performClick()
        rule.onNodeWithText(appString(R.string.onboarding_goals_at_once_title)).assertIsDisplayed()

        rule.onNodeWithText(appString(R.string.onboarding_waitlist_joined)).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.onboarding_join_waitlist)).assertIsNotEnabled()
    }

    @Test
    fun aFullCardOpensEveryGoalOnceTheLearnerSubscribes() {
        api.draft = understoodDraft(understanding = twoGoals(), activeGoalsLeft = 0)
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        rule.onNodeWithText(appString(R.string.subscription_subscribe)).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).assertDoesNotExist()

        api.draft = understoodDraft(understanding = twoGoals(), activeGoalsLeft = null)
        cache.invalidate(setOf(DataDomain.UserSubscription, DataDomain.Allowance, DataDomain.UserSession, DataDomain.Certificates))

        rule.onNodeWithText(appString(R.string.onboarding_looks_right)).performClick()
        rule.waitForIdle()
        assertEquals(
            listOf(listOf("Pass the bar exam", "Learn statistics")),
            api.created.map { input -> input.goals.map { it.title } },
        )
    }
}

private fun twoGoals() =
    goalsUnderstanding().replace(
        "]}",
        """,{"cutoff":null,"examDates":[],"draft":{"kind":"learn","language":"en","prompt":"learn statistics","title":"Learn statistics","details":{}}}]}""",
    )

private fun activeGoalsLimit() =
    buildJsonObject {
        put("period", "total")
        put("resource", "activeGoals")
        put("tier", "free")
    }
