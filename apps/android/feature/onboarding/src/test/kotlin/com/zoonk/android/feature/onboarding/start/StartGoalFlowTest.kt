package com.zoonk.android.feature.onboarding.start

import android.content.ClipData
import android.content.ClipboardManager
import androidx.activity.OnBackPressedDispatcher
import androidx.activity.compose.LocalOnBackPressedDispatcherOwner
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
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
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.onboarding.AttachedSource
import com.zoonk.android.feature.onboarding.DRAFT_ID
import com.zoonk.android.feature.onboarding.EXAM_GOAL_ID
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GOAL_ID
import com.zoonk.android.feature.onboarding.MAX_GOAL_LENGTH
import com.zoonk.android.feature.onboarding.MaterialKind
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.PastedMaterial
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.feature.onboarding.UPLOAD_ID
import com.zoonk.android.feature.onboarding.clarifyingUnderstanding
import com.zoonk.android.feature.onboarding.draftSource
import com.zoonk.android.feature.onboarding.failedDraft
import com.zoonk.android.feature.onboarding.goalsUnderstanding
import com.zoonk.android.feature.onboarding.readingDraft
import com.zoonk.android.feature.onboarding.understoodDraft
import com.zoonk.android.feature.onboarding.uploadAllowance
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.CreateUploadRequest
import com.zoonk.api.models.GoalClarification
import com.zoonk.api.models.GoalClarificationAnswer
import com.zoonk.api.models.GoalUnderstandingInput
import com.zoonk.api.models.OnboardingResume
import com.zoonk.api.models.PathOnboardingDraft
import com.zoonk.api.models.PathOnboardingDraftEdit
import com.zoonk.api.models.PathOnboardingDraftEditDetails
import com.zoonk.api.models.SourceReadStatus
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import java.util.UUID

private const val READ_CHECK_MS = 3_000L

private const val FILE_ID = "5b2c7d1e-9f3a-4b6c-8d0e-1f2a3b4c5d6e"

private val SYLLABUS =
    "BIO 110 — Introductory Biology\n" + (1..30).joinToString("\n") { "Week $it: cells, genetics and evolution, with a lab on Thursday." }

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

    private fun show(
        route: AppRoute.StartGoal = AppRoute.StartGoal(),
        caps: AllowanceResponse? = null,
        restoration: StateRestorationTester? = null,
        readCaps: () -> AllowanceResponse? = { caps },
    ) {
        cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        val allowance = cache.resource(Audience.SignedIn, setOf(DataDomain.Allowance)) { readCaps() }
        store = OnboardingStore(api, cache, session, allowance = allowance) { SignInResult.SignedIn }
        val setContent: (@Composable () -> Unit) -> Unit = restoration?.let { it::setContent } ?: rule::setContent
        setContent {
            backDispatcher = requireNotNull(LocalOnBackPressedDispatcherOwner.current).onBackPressedDispatcher
            hostExtras = (LocalViewModelStoreOwner.current as HasDefaultViewModelProviderFactory).defaultViewModelCreationExtras
            ZoonkTheme {
                val appNavigator = rememberAppNavigator().also { navigator = it }
                owner?.let {
                    CompositionLocalProvider(LocalViewModelStoreOwner provides it) {
                        StartGoalScreen(
                            route,
                            store,
                            allowance,
                            sessionKey = sessionKey,
                            canAttach = sessionKey != null && hasAccount,
                            appNavigator,
                        )
                    }
                }
            }
        }
    }

    @Test
    fun aCappedGuestWithAGoalInSetupSeesTheAccountGate() {
        hasAccount = false
        api.resume = ApiJson.decodeFromString<OnboardingResume>("""{"resume":{"kind":"goal","goalId":"$GOAL_ID","title":"Statistics"}}""")
        show(caps = usedGuestAllowance())

        rule.onNodeWithText(appString(R.string.onboarding_understood_free_account_title)).assertIsDisplayed()
        rule.runOnIdle { assertFalse(navigator.currentRoute is AppRoute.GoalSetup) }
    }

    private fun usedGuestAllowance(): AllowanceResponse =
        ApiJson.decodeFromString(
            """
            {"tier":"guest","activeGoals":{"limit":null,"used":0},"coveredBy":null,"examPrep":{"includesMockExams":false},"generatedLessons":null,"unfinishedLesson":null,
             "resets":{"day":"2026-10-29T00:00:00Z"},"items":[{"kind":"goal","dailyLimit":null,"rollingLimit":null,"totalLimit":1,
             "usedToday":1,"usedLast30Days":1,"usedTotal":1,"fairUseDailyLimit":null,"remaining":null,"availableAt":null}]}
            """.trimIndent(),
        )

    private fun sendGoal(words: String) {
        rule.onNode(hasSetTextAction()).performTextInput(words)
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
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
    fun anExamsTargetScoreSavesFromTheCard() {
        api.draft = understoodDraft(understanding = goalsUnderstanding(details = """{"onboardingId":"$DRAFT_ID","targetScore":"160"}"""))
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        // The choice keeps what was read behind Edit.
        rule.onNodeWithText(appString(R.string.onboarding_edit)).performClick()

        val label = appString(R.string.onboarding_row_target_score)
        rule.onNodeWithContentDescription(appString(R.string.onboarding_edit_fact, label)).performClick()
        rule.onNodeWithContentDescription(label).performTextReplacement("170")
        rule.onNodeWithText(appString(R.string.onboarding_save)).performClick()
        rule.waitForIdle()

        val edit = (api.revisions.single() as PathOnboardingDraftEdit.PathOnboardingDraftEditDetailsValue).value
        assertEquals(PathOnboardingDraftEditDetails.Field.TARGET_SCORE, edit.field)
        assertEquals("170", edit.value)
    }

    @Test
    fun aCorrectionBeingTypedSurvivesARotation() {
        api.draft = understoodDraft(understanding = goalsUnderstanding(details = """{"onboardingId":"$DRAFT_ID","targetScore":"160"}"""))
        val restoration = StateRestorationTester(rule)
        show(AppRoute.StartGoal(draftId = DRAFT_ID), restoration = restoration)
        rule.onNodeWithText(appString(R.string.onboarding_edit)).performClick()
        val label = appString(R.string.onboarding_row_target_score)
        rule.onNodeWithContentDescription(appString(R.string.onboarding_edit_fact, label)).performClick()
        rule.onNodeWithContentDescription(label).assertTextContains("160").performTextReplacement("170")

        restoration.emulateSavedInstanceStateRestore()

        rule.onNodeWithContentDescription(label).assertTextContains("170")
    }

    @Test
    fun aReopenedCardShowsItsMaterialAndSendsItAgainAfterEditing() {
        val source = draftSource("Cell cycle notes", id = UUID.fromString("3f9d2c1e-3b4a-4c5d-8e6f-7a8b9c0d1e2f"))
        api.draft =
            understoodDraft(prompt = "test on Friday").copy(
                materialIntent = PathOnboardingDraft.MaterialIntent.EXAM,
                sources = listOf(source),
            )
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        rule.onNodeWithText(appString(R.string.onboarding_edit)).performClick()

        rule.onNodeWithText(appString(R.string.onboarding_row_material)).assertExists()
        rule.onNodeWithText(source.title).assertExists()
        rule.runOnUiThread { backDispatcher.onBackPressed() }
        rule.onNodeWithText(source.title).assertExists()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.waitForIdle()

        val sent = api.understandCalls.single()
        assertEquals("test on Friday", sent.goal)
        assertEquals(listOf(source.id), sent.sourceIds)
        // The words say what the material is for again: the draft's earlier pick isn't sent back.
        assertEquals(null, sent.materialIntent)
    }

    @Test
    fun aPhotoWithNothingReadableLeavesTheCardButGoesWithTheGoalAgain() {
        val notes = draftSource("Cell cycle notes")
        val photo = draftSource("IMG_2041.jpg", SourceReadStatus.UNREADABLE)
        api.draft =
            understoodDraft(prompt = "test tomorrow").copy(
                materialIntent = PathOnboardingDraft.MaterialIntent.EXAM,
                sources = listOf(notes, photo),
            )
        show(AppRoute.StartGoal(draftId = DRAFT_ID))

        rule.onNodeWithText(notes.title).assertExists()
        rule.onNodeWithText(photo.title).assertDoesNotExist()
        rule.onNodeWithText(appString(R.string.onboarding_row_material_unread_one_note, "IMG_2041.jpg")).assertExists()
        rule.runOnUiThread { backDispatcher.onBackPressed() }
        rule.onNodeWithText(appString(R.string.onboarding_material_unread_one, "IMG_2041.jpg")).assertExists()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.waitForIdle()

        val sent = api.understandCalls.single()
        assertEquals(listOf(notes.id, photo.id), sent.sourceIds)
        assertEquals(null, sent.materialIntent)
    }

    @Test
    fun aPhotoBeingReadIsAskedAboutUntilItsReadingEnds() {
        api.readStatuses = listOf("reading", "reading", "unreadable")
        val photo = AttachedSource(UUID.randomUUID().toString(), "IMG_2041.jpg", SourceReadStatus.READING)
        show()
        rule.runOnUiThread {
            val vm = ViewModelProvider(requireNotNull(owner))[StartGoalViewModel::class.java]
            vm.composer.show(listOf(photo))
        }
        rule.waitForIdle()

        rule.onNode(hasStateDescription(appString(R.string.onboarding_material_reading_state))).assertExists()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).assertIsEnabled()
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
    fun aReusedFileLeavesTheOtherFileCountedWhileItUploads() = overlappingUploads(reusedFirst = true)

    @Test
    fun aNewFileLeavesTheLastSlotReservedUntilTheDuplicateReturns() = overlappingUploads(reusedFirst = false)

    private fun overlappingUploads(reusedFirst: Boolean) {
        val reused = CompletableDeferred<ApiException?>()
        val fresh = CompletableDeferred<ApiException?>()
        api.attachTurns += listOf(reused, fresh)
        api.uploadIds += listOf(UPLOAD_ID, FILE_ID)
        show { uploadAllowance(if (fresh.isCompleted) 1 else 2) }
        addFile()
        addFile()
        val clip = rule.onNodeWithContentDescription(appString(R.string.onboarding_attach_material))
        clip.assertDoesNotExist()
        rule.runOnUiThread { (if (reusedFirst) reused else fresh).complete(null) }
        rule.waitForIdle()
        if (reusedFirst) {
            clip.assertExists()
            rule.onNodeWithText(appPlural(R.plurals.onboarding_uploads_left, 1, "1")).assertExists()
        } else {
            clip.assertDoesNotExist()
        }
        rule.runOnUiThread { (if (reusedFirst) fresh else reused).complete(null) }
        rule.waitForIdle()
        rule.onNodeWithText(appPlural(R.plurals.onboarding_uploads_left, 1, "1")).assertExists()
        clip.assertExists()
    }

    @Test
    fun aDailyFileSigningRefusalShowsTheUploadDay() = fileLimit("day", R.string.limit_uploads_day)

    @Test
    fun aRollingFileSigningRefusalShowsTheUploadLimit() = fileLimit("rolling30Days", R.string.limit_uploads_used)

    private fun fileLimit(
        period: String,
        message: Int,
    ) {
        api.uploadFailure =
            ApiException(
                ApiError.Unavailable,
                "USAGE_LIMIT_REACHED",
                status = 402,
                details =
                    buildJsonObject {
                        putJsonObject("limit") {
                            put("resource", "upload")
                            put("tier", "free")
                            put("period", period)
                            put("availableAt", "2099-01-01T00:00:00Z")
                        }
                    },
            )
        show()
        addFile()
        rule.onNodeWithContentDescription(appString(message), substring = true).assertExists()
        rule.onNodeWithText(appString(R.string.onboarding_attach_failed)).assertDoesNotExist()
        assertTrue(api.attachRequests.isEmpty())
        assertTrue(api.materialWrites.isEmpty())
    }

    @Test
    fun reopeningStartUsesTheSavedFileOnceAndAskingClearsIt() {
        show()
        addFile()
        leaveAndOpenAgain()
        rule.onNodeWithText("Notes.pdf").assertExists()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.onNodeWithText(appString(R.string.onboarding_intent_questions)).performClick()
        rule.waitForIdle()
        assertTrue(api.understandCalls.isEmpty())
        assertTrue(api.material.sources.isEmpty())
        rule.onNode(hasSetTextAction()).performTextInput("Why does mitosis have four phases?")
        rule.onNodeWithContentDescription(appString(R.string.onboarding_ask)).performClick()
        rule.waitForIdle()
        assertEquals(listOf("Why does mitosis have four phases?"), api.asked)
        rule.runOnUiThread { backDispatcher.onBackPressed() }
        rule.waitForIdle()
        leaveAndOpenAgain()
        rule.onNodeWithText("Notes.pdf").assertExists()
        assertEquals(1, api.attachRequests.size)
    }

    @Test
    fun backFromTheCardRestoresUnsentMaterialEvenIfTheClearIsStillPending() {
        val notes = draftSource("Notes.pdf", id = UUID.fromString(UPLOAD_ID))
        api.understood = { understoodDraft(prompt = it).copy(sources = listOf(notes)) }
        show()
        addFile()
        api.materialWriteGate = CompletableDeferred()
        rule.onNode(hasSetTextAction()).performTextInput("test on Friday")
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        personalize().assertIsDisplayed()
        rule.runOnUiThread { backDispatcher.onBackPressed() }
        rule.waitForIdle()
        api.materialWriteGate?.complete(Unit)
        rule.waitForIdle()
        assertEquals(listOf(listOf(notes.id), emptyList(), listOf(notes.id)), api.materialWrites.map { it.sourceIds })
        leaveAndOpenAgain()
        rule.onNodeWithText("Notes.pdf").assertExists()
        assertEquals(1, api.attachRequests.size)
    }

    @Test
    fun aFailedSaveRetainsTheUploadForRetryWithoutSigningAgain() {
        api.materialFailure = ApiException(ApiError.Network)
        show()
        addFile()
        rule.onNodeWithText(appString(R.string.onboarding_material_save_failed)).assertExists()
        api.materialFailure = null
        rule.onNodeWithText(appString(R.string.load_failed_try_again)).performClick()
        rule.waitForIdle()
        assertEquals(1, api.attachRequests.size)
        assertEquals(
            UUID.fromString(UPLOAD_ID),
            api.material.sources
                .single()
                .id,
        )
    }

    @Test
    fun aConflictKeepsLocalWorkAndStopsWritingOverAnotherDevicesRevision() {
        api.materialFailure = ApiException(ApiError.Unavailable, status = 409)
        show()
        addFile()
        api.material = api.material.copy(revision = UUID.randomUUID(), sources = listOf(draftSource("Elsewhere.pdf")))
        rule.onNodeWithText(appString(R.string.load_failed_try_again)).assertDoesNotExist()
        rule.onNodeWithText("Notes.pdf").assertExists()
        rule.onNodeWithText(appString(R.string.onboarding_material_save_failed)).assertExists()
        rule.runOnUiThread { vm().removeAttached(UPLOAD_ID) }
        rule.waitForIdle()
        assertEquals(1, api.materialWrites.size)
        assertEquals(
            "Elsewhere.pdf",
            api.material.sources
                .single()
                .title,
        )
    }

    @Test
    fun aFailedClearShowsOnQuestionsAndCanBeRetriedThere() {
        show()
        addFile()
        api.materialFailure = ApiException(ApiError.Network)
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.onNodeWithText(appString(R.string.onboarding_intent_questions)).performClick()
        rule.onNodeWithText(appString(R.string.onboarding_material_save_failed)).assertExists()
        api.materialFailure = null
        rule.onNodeWithText(appString(R.string.load_failed_try_again)).performClick()
        rule.waitForIdle()
        assertTrue(api.material.sources.isEmpty())
        assertTrue(api.understandCalls.isEmpty())
    }

    @Test
    fun aRemovalDuringASaveUsesTheNewRevisionAndLeavesNothingToRestore() {
        api.materialWriteGate = CompletableDeferred()
        show()
        addFile()
        rule.runOnUiThread { vm().removeAttached(UPLOAD_ID) }
        rule.waitForIdle()
        assertEquals(1, api.materialWrites.size)
        api.materialWriteGate?.complete(Unit)
        rule.waitForIdle()
        assertEquals(2, api.materialWrites.size)
        assertTrue(api.material.sources.isEmpty())
    }

    @Test
    fun retryingAFailedReadLoadsTheOriginalMaterialBeforeAcceptingEdits() {
        val notes = draftSource("Existing.pdf")
        api.material = api.material.copy(revision = UUID.randomUUID(), sources = listOf(notes))
        api.materialReadFailure = ApiException(ApiError.Network)
        show()
        rule.onNodeWithText(appString(R.string.onboarding_material_load_failed)).assertExists()
        rule.onNode(hasSetTextAction()).assertDoesNotExist()
        api.materialReadFailure = null
        rule.onNodeWithText(appString(R.string.load_failed_try_again)).performClick()
        rule.onNodeWithText(notes.title).assertExists()
        rule.onNode(hasSetTextAction()).assertExists()
        assertTrue(api.materialWrites.isEmpty())
        assertTrue(api.attachRequests.isEmpty())
    }

    @Test
    fun aLateReadCannotReplaceANewFileOrOverwriteAnotherDevicesDraft() {
        val earlier = draftSource("Earlier.pdf")
        api.material = api.material.copy(revision = UUID.randomUUID(), sources = listOf(earlier))
        api.materialReadGate = CompletableDeferred()
        show()
        rule.onNode(hasSetTextAction()).assertDoesNotExist()
        addFile()
        api.materialReadGate?.complete(Unit)
        rule.waitForIdle()
        assertEquals(listOf(UPLOAD_ID), vm().composer.sourceIds)
        assertTrue(api.materialWrites.isEmpty())
        assertEquals(listOf(earlier), api.material.sources)
    }

    @Test
    fun typedReplacementBecomesMaterialAndDoesNotReplaceTheGoalOrReadableFiles() {
        val notes = draftSource("Readable.pdf")
        api.draft = understoodDraft(prompt = "test tomorrow").copy(materialMissing = true, sources = listOf(notes))
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        rule
            .onNodeWithContentDescription(
                appString(R.string.onboarding_edit_fact, appString(R.string.onboarding_row_material)),
            ).performClick()
        rule.onNode(hasSetTextAction()).performTextInput("Mitosis has four phases.")
        rule.onNodeWithText(appString(R.string.onboarding_save)).performClick()
        rule.waitForIdle()
        val text = (api.attachRequests.single() as CreateUploadRequest.CreateUploadRequestTextValue).value
        assertEquals("Mitosis has four phases.", text.text)
        val sent = api.understandCalls.single()
        assertEquals("test tomorrow", sent.goal)
        assertEquals(listOf(notes.id, UUID.fromString(UPLOAD_ID)), sent.sourceIds)
    }

    @Test
    fun correctingUnreadableMaterialKeepsTheOtherSourcesAndExamIntent() {
        val notes = draftSource("Readable.pdf")
        api.draft =
            understoodDraft(prompt = "test tomorrow").copy(
                materialIntent = PathOnboardingDraft.MaterialIntent.EXAM,
                sources = listOf(notes, draftSource("Blurry.jpg", SourceReadStatus.UNREADABLE)),
            )
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        rule
            .onNodeWithContentDescription(
                appString(R.string.onboarding_edit_fact, appString(R.string.onboarding_row_material)),
            ).performClick()
        addFile()
        api.refusal = ApiException(ApiError.Network)
        rule.onNodeWithText(appString(R.string.onboarding_save)).performClick()
        rule.waitForIdle()
        assertTrue(vm().entryError != null)
        rule.onNodeWithText("Notes.pdf").assertExists()
        api.refusal = null
        rule.onNodeWithText(appString(R.string.onboarding_save)).performClick()
        rule.waitForIdle()
        assertEquals(1, api.attachRequests.size)
        assertEquals(2, api.understandCalls.size)
        val sent = api.understandCalls.last()
        assertEquals("test tomorrow", sent.goal)
        assertEquals(listOf(notes.id, UUID.fromString(UPLOAD_ID)), sent.sourceIds)
        assertEquals(GoalUnderstandingInput.MaterialIntent.EXAM, sent.materialIntent)
        assertTrue(api.materialWrites.isEmpty())
    }

    @Test
    fun aGoalSentWhileMaterialIsBeingAddedWaitsAndGoesWithIt() {
        api.attachGate = CompletableDeferred()
        show()
        rule.onNode(hasSetTextAction()).performTextInput("test on Friday")
        addFile()

        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.waitForIdle()
        assertTrue(api.understandCalls.isEmpty())

        api.attachGate?.complete(Unit)
        rule.waitForIdle()

        val sent = api.understandCalls.single()
        assertEquals("test on Friday", sent.goal)
        assertEquals(listOf(UUID.fromString(UPLOAD_ID)), sent.sourceIds)
    }

    @Test
    fun nothingTappedWhileTheGoalWaitsForItsMaterialChangesWhatItGoesWith() {
        api.attachGate = CompletableDeferred()
        api.uploadIds += listOf(FILE_ID, UPLOAD_ID)
        show()
        rule.onNode(hasSetTextAction()).performTextInput("test on Friday")
        pasteSyllabus()
        addFile()

        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.waitForIdle()

        rule.onNodeWithText("BIO 110 — Introductory Biology").performClick()
        rule.onNodeWithText(appString(R.string.onboarding_remove_text)).assertExists()
        rule.onNodeWithText(appString(R.string.onboarding_put_back_text)).assertDoesNotExist()

        api.attachGate?.complete(Unit)
        rule.waitForIdle()

        val sent = api.understandCalls.single()
        assertEquals("test on Friday", sent.goal)
        assertEquals(setOf(FILE_ID, UPLOAD_ID).map(UUID::fromString).toSet(), sent.sourceIds?.toSet())
    }

    @Test
    fun aGoalSentWhileMaterialIsBeingAddedIsNotSentWhenTheLearnerComesBackAfterLeaving() {
        api.attachGate = CompletableDeferred()
        show()
        rule.onNode(hasSetTextAction()).performTextInput("test on Friday")
        addFile()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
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
        rule.onNodeWithText(appString(R.string.onboarding_continue)).assertIsEnabled()
    }

    @Test
    fun aGoalSentWhileMaterialFailsToBeAddedStaysToShowWhy() {
        api.attachGate = CompletableDeferred()
        api.attachFailure = ApiException(ApiError.Unavailable)
        show()
        rule.onNode(hasSetTextAction()).performTextInput("test on Friday")
        addFile()

        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        api.attachGate?.complete(Unit)
        rule.waitForIdle()

        assertTrue(api.understandCalls.isEmpty())
        rule.onNodeWithText(appString(R.string.onboarding_attach_failed)).assertExists()
        rule.onNodeWithText("test on Friday").assertExists()
    }

    @Test
    fun aFileTakenOutWhileBeingAddedCanNeitherBlockTheGoalNorSayItFailed() {
        val removed = CompletableDeferred<ApiException?>()
        val replacement = CompletableDeferred<ApiException?>()
        api.attachTurns += listOf(removed, replacement)
        show()
        rule.onNode(hasSetTextAction()).performTextInput("test on Friday")
        addFile()
        rule.runOnUiThread { vm().run { removeAttached(composer.chips.single().key) } }
        addFile()

        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.runOnUiThread { removed.complete(ApiException(ApiError.Unavailable)) }
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.onboarding_attach_failed)).assertDoesNotExist()

        rule.runOnUiThread { replacement.complete(null) }
        rule.waitForIdle()

        val sent = api.understandCalls.single()
        assertEquals("test on Friday", sent.goal)
        assertEquals(listOf(UUID.fromString(UPLOAD_ID)), sent.sourceIds)
    }

    @Test
    fun aFileTakenOutWhileTheGoalWaitsForItDoesNotGoWithTheGoalWhenItLands() = sendThenTakeOutTheFile(landsWith = null)

    @Test
    fun aFileTakenOutWhileTheGoalWaitsForItDoesNotBlockTheGoalWhenItFails() =
        sendThenTakeOutTheFile(landsWith = ApiException(ApiError.Unavailable))

    private fun sendThenTakeOutTheFile(landsWith: ApiException?) {
        val upload = CompletableDeferred<ApiException?>()
        api.attachTurns += upload
        show()
        rule.onNode(hasSetTextAction()).performTextInput("test on Friday")
        addFile()

        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.runOnUiThread { vm().run { removeAttached(composer.chips.single().key) } }
        rule.runOnUiThread { upload.complete(landsWith) }
        rule.waitForIdle()

        val sent = api.understandCalls.single()
        assertEquals("test on Friday", sent.goal)
        assertTrue(sent.sourceIds.isNullOrEmpty())
        rule.onNodeWithText(appString(R.string.onboarding_attach_failed)).assertDoesNotExist()
    }

    @Test
    fun materialAloneTakenOutWhileTheGoalWaitsForItSendsNothing() {
        api.attachGate = CompletableDeferred()
        show()
        addFile()

        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.runOnUiThread { vm().run { removeAttached(composer.chips.single().key) } }
        rule.waitForIdle()
        api.attachGate?.complete(Unit)
        rule.waitForIdle()

        assertTrue(api.understandCalls.isEmpty())
        assertEquals(null, vm().heldGoal)
    }

    private fun vm() = ViewModelProvider(requireNotNull(owner))[StartGoalViewModel::class.java]

    /** A file picked from the paperclip's menu, which is registered as it's added. */
    private fun addFile() {
        rule.runOnUiThread { vm().addFile(PickedFile("Notes.pdf", "application/pdf", 3) { "abc".byteInputStream() }, "en") }
        rule.waitForIdle()
    }

    /** A syllabus pasted into the box: past what the words keep, so it's held as material, not cut. */
    private fun pasteSyllabus() {
        rule.onNode(hasSetTextAction()).performTextInput(SYLLABUS)
        rule.waitForIdle()
    }

    @Test
    fun aLongPasteIsHeldOnTheDeviceAndRegisteredBeforeTheGoalGoes() {
        show()
        rule.onNode(hasSetTextAction()).performTextInput("test on Friday")
        pasteSyllabus()

        rule.onNodeWithText("BIO 110 — Introductory Biology").assertExists()
        assertTrue(api.attachRequests.isEmpty())

        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.waitForIdle()

        val text = (api.attachRequests.single() as CreateUploadRequest.CreateUploadRequestTextValue).value
        assertEquals(SYLLABUS, text.text)
        assertEquals("BIO 110 — Introductory Biology", text.title)
        val sent = api.understandCalls.single()
        assertEquals("test on Friday", sent.goal)
        assertEquals(listOf(UUID.fromString(UPLOAD_ID)), sent.sourceIds)
        assertEquals(null, sent.materialIntent)
    }

    @Test
    fun aFileAddedWhileAHeldPasteIsRegisteredGoesWithTheGoal() {
        val registration = CompletableDeferred<ApiException?>()
        val file = CompletableDeferred<ApiException?>()
        api.attachTurns += listOf(registration, file)
        api.uploadIds += listOf(UPLOAD_ID, FILE_ID)
        show()
        rule.onNode(hasSetTextAction()).performTextInput("test on Friday")
        pasteSyllabus()

        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.waitForIdle()
        addFile()
        rule.runOnUiThread { registration.complete(null) }
        rule.waitForIdle()
        assertTrue(api.understandCalls.isEmpty())

        rule.runOnUiThread { file.complete(null) }
        rule.waitForIdle()

        val sent = api.understandCalls.single()
        assertEquals("test on Friday", sent.goal)
        assertEquals(setOf(UUID.fromString(UPLOAD_ID), UUID.fromString(FILE_ID)), sent.sourceIds.orEmpty().toSet())
    }

    @Test
    fun aFileThatFailsWhileAHeldPasteIsRegisteredSendsNothing() {
        val registration = CompletableDeferred<ApiException?>()
        val file = CompletableDeferred<ApiException?>()
        api.attachTurns += listOf(registration, file)
        show()
        rule.onNode(hasSetTextAction()).performTextInput("test on Friday")
        pasteSyllabus()

        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.waitForIdle()
        addFile()
        rule.runOnUiThread { file.complete(ApiException(ApiError.Unavailable)) }
        rule.waitForIdle()
        rule.runOnUiThread { registration.complete(null) }
        rule.waitForIdle()

        assertTrue(api.understandCalls.isEmpty())
        rule.onNodeWithText(appString(R.string.onboarding_attach_failed)).assertExists()
    }

    @Test
    fun aHeldPasteThatCantBeRegisteredSendsNothingAndStaysInTheBox() {
        api.attachFailure = ApiException(ApiError.Unavailable)
        show()
        rule.onNode(hasSetTextAction()).performTextInput("test on Friday")
        pasteSyllabus()

        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.waitForIdle()

        assertTrue(api.understandCalls.isEmpty())
        rule.onNodeWithText(appString(R.string.onboarding_attach_failed)).assertExists()
        rule.onNodeWithText("BIO 110 — Introductory Biology").assertExists()
    }

    @Test
    fun aPasteTakenOutWhileTheGoalWaitsForItDoesNotGoWithTheGoalWhenItLands() = sendThenTakeOutThePaste(landsWith = null)

    @Test
    fun aPasteTakenOutWhileTheGoalWaitsForItDoesNotBlockTheGoalWhenItFails() =
        sendThenTakeOutThePaste(landsWith = ApiException(ApiError.Unavailable))

    private fun sendThenTakeOutThePaste(landsWith: ApiException?) {
        val registration = CompletableDeferred<ApiException?>()
        api.attachTurns += registration
        show()
        rule.onNode(hasSetTextAction()).performTextInput("test on Friday")
        pasteSyllabus()

        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.waitForIdle()
        assertEquals(1, api.attachRequests.size)
        rule.runOnUiThread { vm().run { removeAttached(composer.chips.single().key) } }
        rule.runOnUiThread { registration.complete(landsWith) }
        rule.waitForIdle()

        val sent = api.understandCalls.single()
        assertEquals("test on Friday", sent.goal)
        assertTrue(sent.sourceIds.isNullOrEmpty())
        rule.onNodeWithText(appString(R.string.onboarding_attach_failed)).assertDoesNotExist()
    }

    @Test
    fun aWordPastedPastTheLimitIsHeldWholeNotCut() {
        show()
        val typed = "a".repeat(MAX_GOAL_LENGTH - 2)
        rule.runOnUiThread { vm().words.setTextAndPlaceCursorAtEnd(typed) }
        val clipboard = RuntimeEnvironment.getApplication().getSystemService(ClipboardManager::class.java)
        clipboard.setPrimaryClip(ClipData.newPlainText("", "mitosis"))
        rule.onNode(hasSetTextAction()).performClick()
        rule.waitForIdle()

        rule.onNode(hasSetTextAction()).performSemanticsAction(SemanticsActions.PasteText)
        rule.waitForIdle()

        rule.onNode(hasSetTextAction()).assertIsFocused()
        assertEquals(typed, vm().words.text.toString())
        assertEquals(listOf("mitosis"), vm().composer.chips.map { it.text })
    }

    @Test
    fun aTextPutBackKeepsItsLinesUnderTheWords() {
        show()
        rule.onNode(hasSetTextAction()).performTextInput("test on Friday")
        pasteSyllabus()

        rule.runOnUiThread {
            vm().putBack(
                vm()
                    .composer.chips
                    .single()
                    .key,
            )
        }
        rule.waitForIdle()

        assertEquals("test on Friday\n$SYLLABUS", vm().words.text.toString())
        assertTrue(vm().composer.chips.isEmpty())
    }

    @Test
    fun aLinkThatCantBeAddedStaysWordsWhileItFitsAndIsHeldAsTextWhenItDoesnt() {
        show()
        val url = "https://openstax.org/books/biology-2e"

        rule.runOnUiThread {
            assertFalse(vm().paste(PastedMaterial.Link(url, fits = true), hasAccount = true, canUpload = false, language = "en"))
            assertTrue(vm().paste(PastedMaterial.Link(url, fits = false), hasAccount = true, canUpload = false, language = "en"))
        }

        val held = vm().composer.chips.single()
        assertEquals(MaterialKind.Text, held.kind)
        assertEquals(url, held.text)
        assertTrue(api.attachRequests.isEmpty())
    }

    @Test
    fun materialWithNoWordsAsksWhatItsForAndBackKeepsIt() {
        show()
        pasteSyllabus()

        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.onboarding_intent_title)).assertIsDisplayed()
        assertTrue(api.attachRequests.isEmpty())

        rule.runOnUiThread { backDispatcher.onBackPressed() }
        rule.waitForIdle()
        rule.onNodeWithText("BIO 110 — Introductory Biology").assertExists()

        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.onNodeWithText(appString(R.string.onboarding_intent_exam)).performClick()
        rule.waitForIdle()

        assertEquals(1, api.attachRequests.size)
        val sent = api.understandCalls.single()
        assertEquals(listOf(UUID.fromString(UPLOAD_ID)), sent.sourceIds)
        assertEquals(GoalUnderstandingInput.MaterialIntent.EXAM, sent.materialIntent)
    }

    @Test
    fun aQuestionSentWithMaterialIsAskedAboutItOnce() {
        api.understood = { prompt ->
            understoodDraft(prompt = prompt, understanding = """{"status":"explain","question":"Why mitosis"}""")
                .copy(sources = listOf(draftSource("Notes.pdf", id = UUID.fromString(UPLOAD_ID))))
        }
        show()
        rule.onNode(hasSetTextAction()).performTextInput("why does mitosis have four phases?")
        addFile()

        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.waitForIdle()

        assertEquals(listOf("why does mitosis have four phases?"), api.asked)
        rule.onNodeWithText(appString(R.string.onboarding_questions_title)).assertIsDisplayed()
        assertTrue(api.created.isEmpty())

        rule.runOnUiThread { backDispatcher.onBackPressed() }
        rule.onNodeWithText("why does mitosis have four phases?").assertExists()
        assertEquals(1, api.asked.size)
    }

    private fun hasStateDescription(state: String) = SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, state)

    @Test
    fun switchingAccountsRestoresOnlyTheNewLearnersSourcesAndDropsLocalPastes() {
        api.material = api.material.copy(revision = UUID.randomUUID(), sources = listOf(draftSource("Ana.pdf")))
        show()
        rule.onNodeWithText("Ana.pdf").assertExists()
        pasteSyllabus()
        api.material = api.material.copy(revision = UUID.randomUUID(), sources = listOf(draftSource("Bia.pdf")))
        rule.runOnUiThread {
            session.session = AuthenticatedSession("bia", "token-b", "local-b")
            cache.followSession()
            sessionKey = "local-b"
        }
        rule.onNodeWithText("Bia.pdf").assertExists()
        rule.onNodeWithText("Ana.pdf").assertDoesNotExist()
        rule.onNodeWithText("BIO 110 — Introductory Biology").assertDoesNotExist()
        assertTrue(api.materialWrites.isEmpty())
    }

    @Test
    fun anotherLearnerSeesNoneOfThePreviousOnesWork() {
        show()
        sendGoal("pass the bar exam")
        personalize().assertIsDisplayed()

        sessionKey = "local-b"

        rule.onNodeWithText(appString(R.string.onboarding_learn_title)).assertIsDisplayed()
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
    fun notesAGuestWroteForTheirGoalGoWithItsWordsOnceTheyHaveAnAccount() {
        hasAccount = false
        api.draft = understoodDraft(prompt = "get on top of my geology notes", understanding = naming(goalsUnderstanding()))
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        val next = rule.onNodeWithText(appString(R.string.onboarding_continue))
        rule.onNodeWithText(appString(R.string.own_material_title)).assertIsDisplayed()
        rule.onNode(hasSetTextAction()).performTextInput("Igneous rocks form from cooling magma.")
        rule.onNodeWithContentDescription(appString(R.string.onboarding_attach_material)).assertIsDisplayed()
        next.performClick()
        rule.onNodeWithText(appString(R.string.onboarding_attach_sign_in)).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.onboarding_create_account)).assertIsDisplayed()
        assertTrue(api.attachRequests.isEmpty())

        session.session = AuthenticatedSession("bia", "token-b", "local-b")
        cache.followSession()
        sessionKey = "local-b"
        hasAccount = true
        next.performClick()
        rule.waitForIdle()

        val text = (api.attachRequests.single() as CreateUploadRequest.CreateUploadRequestTextValue).value
        assertEquals("Igneous rocks form from cooling magma.", text.text)
        val sent = api.understandCalls.single()
        assertEquals("get on top of my geology notes", sent.goal)
        assertEquals(UUID.fromString(DRAFT_ID), sent.answersFrom)
        assertEquals(listOf(UUID.fromString(UPLOAD_ID)), sent.sourceIds)
    }

    @Test
    fun goingOnWithoutTheNotesIsNotAskedAgainAfterTheNextAnswer() {
        val question = "Which class are the notes from?"
        api.draft = understoodDraft(prompt = "study my notes", understanding = naming(clarifyingUnderstanding(question, listOf("Geology"))))
        api.understood = {
            understoodDraft(prompt = it, understanding = naming(goalsUnderstanding()))
                .copy(id = UUID.fromString("7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d"))
                .also { next -> api.draft = next }
        }
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        rule.onNodeWithText(question).assertDoesNotExist()
        rule.onNodeWithText(appString(R.string.onboarding_not_now)).performClick()

        rule.onNodeWithText("Geology").performClick()
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()

        personalize().assertIsDisplayed()
        assertEquals(null, api.understandCalls.single().sourceIds)
    }

    /** [understanding] of words that name material the learner has. */
    private fun naming(understanding: String) = understanding.replaceFirst("{", "{\"offersMaterial\":true,")

    @Test
    fun backWhileSendingKeepsTheEditedGoalWhenTheDraftArrives() {
        val reply = CompletableDeferred<Unit>()
        api.understood = {
            reply.await()
            readingDraft(prompt = it)
        }
        show()
        sendGoal("learn Portuguese")
        rule.onNodeWithText(appString(R.string.onboarding_understanding_title)).assertIsDisplayed()

        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()
        rule.onNodeWithText("learn Portuguese").performTextReplacement("learn Brazilian Portuguese")
        reply.complete(Unit)
        rule.waitForIdle()

        rule.onNodeWithText("learn Brazilian Portuguese").assertIsDisplayed()
        assertFalse(store.wasSentHere(DRAFT_ID))
    }

    @Test
    fun aLateFailureAfterSystemBackLeavesTheReplacementSendAlone() {
        val first = CompletableDeferred<Unit>()
        val second = CompletableDeferred<Unit>()
        api.understood = {
            if (it == "learn Portuguese") {
                first.await()
                throw ApiException(ApiError.Network)
            }
            second.await()
            understoodDraft(prompt = it)
        }
        show()
        sendGoal("learn Portuguese")
        rule.onNodeWithText(appString(R.string.onboarding_understanding_title)).assertIsDisplayed()
        rule.runOnUiThread { backDispatcher.onBackPressed() }
        rule.onNode(hasSetTextAction()).performTextReplacement("learn Brazilian Portuguese")
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.waitForIdle()

        first.complete(Unit)
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.onboarding_understanding_title)).assertIsDisplayed()
        second.complete(Unit)
        personalize().assertIsDisplayed()
        assertEquals(listOf("learn Portuguese", "learn Brazilian Portuguese"), api.understandCalls.map { it.goal })
    }

    @Test
    fun leavingADraftTakesBackWhatItsTapAllowed() {
        api.understood = { readingDraft(prompt = it) }
        show()
        sendGoal("how does inflation work")
        assertTrue(store.wasSentHere(DRAFT_ID))

        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()

        rule.onNodeWithText(appString(R.string.onboarding_learn_title)).assertIsDisplayed()
        assertFalse(store.wasSentHere(DRAFT_ID))
    }

    @Test
    fun answersGoWithTheirDraftAndBackKeepsThemToChange() {
        val asked = listOf("A job interview", "Starting the job")
        val secondId = UUID.fromString("7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d")
        val second =
            understoodDraft(understanding = clarifyingUnderstanding("Which part of the job?", listOf("Debugging", "Writing docs")))
                .copy(
                    id = secondId,
                    clarifications = listOf(GoalClarification("A job interview", asked, "What are you getting ready for?")),
                )
        api.draft = understoodDraft(understanding = clarifyingUnderstanding("What are you getting ready for?", asked))
        api.understood = { second.also { api.draft = it } }
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        val back = rule.onNodeWithContentDescription(appString(R.string.navigation_back))
        val next = rule.onNodeWithText(appString(R.string.onboarding_continue))

        rule.onNodeWithText("A job interview").performClick()
        next.performClick()
        rule.onNodeWithText("Which part of the job?").assertIsDisplayed()
        assertEquals(GoalClarificationAnswer("A job interview", UUID.fromString(DRAFT_ID)), api.understandCalls.single().answering)

        back.performClick()
        rule.onNodeWithText("A job interview").assertIsSelected()
        next.performClick()
        rule.onNodeWithText("Which part of the job?").assertIsDisplayed()
        assertEquals(1, api.understandCalls.size)

        back.performClick()
        rule.onNodeWithText(appString(R.string.onboarding_something_else)).performClick()
        rule.onNode(hasSetTextAction()).performTextInput("A promotion")
        next.performClick()
        rule.waitForIdle()
        assertEquals(GoalClarificationAnswer("A promotion", secondId, turn = 0), api.understandCalls.last().answering)
    }

    @Test
    fun aQuestionWithNoChoicesNamesItsFieldByTheQuestion() {
        api.draft = understoodDraft(understanding = clarifyingUnderstanding("What work do you do?"))
        show(AppRoute.StartGoal(draftId = DRAFT_ID))

        rule.onNode(hasContentDescription("What work do you do?") and hasSetTextAction()).assertIsFocused()
    }

    @Test
    fun backWhileTheNextQuestionIsReadOpensTheAnswerJustGiven() {
        val asked = listOf("A job interview", "Starting the job")
        val secondId = UUID.fromString("7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d")
        val reading =
            readingDraft().copy(
                id = secondId,
                clarifications = listOf(GoalClarification("A job interview", asked, "What are you getting ready for?")),
            )
        api.draft = understoodDraft(understanding = clarifyingUnderstanding("What are you getting ready for?", asked))
        api.understood = { reading.also { api.draft = it } }
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        val next = rule.onNodeWithText(appString(R.string.onboarding_continue))

        rule.onNodeWithText("A job interview").performClick()
        next.performClick()
        rule.onNodeWithText(appString(R.string.onboarding_understanding_title)).assertIsDisplayed()

        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()
        rule.onNodeWithText("A job interview").assertIsSelected()
        next.performClick()

        rule.onNodeWithText(appString(R.string.onboarding_understanding_title)).assertIsDisplayed()
        assertEquals(1, api.understandCalls.size)
    }

    @Test
    fun backWaitsWhileTheGoalIsBeingMade() {
        api.draft = understoodDraft()
        val create = CompletableDeferred<Unit>()
        api.createGate = create
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        personalize().performClick()

        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).assertIsNotEnabled()
        rule.runOnUiThread { backDispatcher.onBackPressed() }
        rule.onNodeWithText(appString(R.string.onboarding_learn_title)).assertDoesNotExist()
        create.complete(Unit)
        rule.waitForIdle()

        assertEquals(1, api.created.size)
        assertEquals(AppRoute.GoalSetup(GOAL_ID, personalize = true), navigator.currentRoute)
    }

    private fun returnToConfirmedCard() {
        val route = AppRoute.StartGoal(draftId = DRAFT_ID)
        show(route)
        rule.runOnIdle { navigator.open(route) }
        confirmAndReturn(route)
    }

    /** One goal starts from the choice, several from the card. */
    private fun confirmLabel() =
        appString(
            if (api.draft.understanding.toString().contains(
                    "Learn statistics",
                )
            ) {
                R.string.onboarding_looks_right
            } else {
                R.string.onboarding_guide_personalize
            },
        )

    /** The overview's Personalize button, not its step of the same name. */
    private fun personalize() = rule.onNode(hasText(appString(R.string.onboarding_guide_personalize)) and hasClickAction())

    private fun confirmAndReturn(route: AppRoute.StartGoal) {
        val confirm = confirmLabel()
        rule.onNode(hasText(confirm) and hasClickAction()).performClick()
        rule.runOnIdle {
            assertEquals(
                AppRoute.GoalSetup(GOAL_ID, personalize = confirm == appString(R.string.onboarding_guide_personalize)),
                navigator.currentRoute,
            )
            navigator.back()
            assertEquals(route, navigator.currentRoute)
        }
        rule.onNode(hasText(confirm) and hasClickAction()).assertIsDisplayed()
        assertTrue(api.releases.isEmpty())
        assertTrue(api.archived.isEmpty())
    }

    @Test
    fun confirmingAgainResumesTheSameGoalEvenWhenItTookTheLastSlot() {
        api.draft = understoodDraft(activeGoalsLeft = 1)
        returnToConfirmedCard()
        api.draft = understoodDraft(activeGoalsLeft = 0).copy(goalId = UUID.fromString(GOAL_ID))
        rule.runOnIdle { store.drafts[DRAFT_ID].invalidate() }

        personalize().performClick()
        rule.runOnIdle { assertEquals(AppRoute.GoalSetup(GOAL_ID, personalize = true), navigator.currentRoute) }
        assertEquals(1, api.created.size)
        assertTrue(api.releases.isEmpty())
        assertTrue(api.archived.isEmpty())
    }

    @Test
    fun submittingTheSameMaterialWithPrefilledWordsOrTheSameIntentKeepsTheConfirmedGoal() {
        val source = draftSource("Exam notes")
        api.draft =
            understoodDraft(prompt = appString(R.string.onboarding_material_goal_exam, source.title)).copy(
                materialIntent = PathOnboardingDraft.MaterialIntent.EXAM,
                sources = listOf(source),
            )
        returnToConfirmedCard()
        rule.runOnUiThread { backDispatcher.onBackPressed() }
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        personalize().assertIsDisplayed()
        rule.runOnUiThread { backDispatcher.onBackPressed() }
        rule.onNode(hasSetTextAction()).performTextReplacement("")
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        rule.onNodeWithText(appString(R.string.onboarding_intent_exam)).performClick()
        personalize().performClick()

        rule.runOnIdle { assertEquals(AppRoute.GoalSetup(GOAL_ID, personalize = true), navigator.currentRoute) }
        assertEquals(1, api.created.size)
        assertTrue(api.releases.isEmpty())
        assertTrue(api.understandCalls.isEmpty())
    }

    @Test
    fun resubmittingAConfirmedGoalClearsTheMaterialThatBackPutInTheBox() {
        val notes = draftSource("Notes.pdf", id = UUID.fromString(UPLOAD_ID))
        api.draft = understoodDraft(prompt = "test on Friday").copy(sources = listOf(notes))
        api.understood = { api.draft }
        val route = AppRoute.StartGoal()
        show(route)
        rule.runOnIdle { navigator.open(route) }
        addFile()
        rule.onNode(hasSetTextAction()).performTextInput(api.draft.prompt)
        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        confirmAndReturn(route)
        rule.runOnUiThread { backDispatcher.onBackPressed() }
        rule.waitForIdle()
        assertEquals(listOf(notes.id), api.material.sources.map { it.id })

        rule.onNodeWithText(appString(R.string.onboarding_continue)).performClick()
        personalize().assertIsDisplayed()
        assertEquals(1, api.understandCalls.size)
        assertTrue(api.releases.isEmpty())
        assertTrue(api.material.sources.isEmpty())
    }

    @Test
    fun onlySavingTheCorrectionReplacesTheGoalsFromThisCard() {
        api.draft = understoodDraft(understanding = goalsUnderstanding(details = """{"onboardingId":"$DRAFT_ID","targetScore":"160"}"""))
        returnToConfirmedCard()

        rule.onNodeWithText(appString(R.string.onboarding_edit)).performClick()
        val label = appString(R.string.onboarding_row_target_score)
        rule.onNodeWithContentDescription(appString(R.string.onboarding_edit_fact, label)).performClick()
        rule.onNodeWithContentDescription(label).performTextReplacement("170")
        assertTrue(api.releases.isEmpty())
        assertTrue(api.archived.isEmpty())
        rule.onNodeWithText(appString(R.string.onboarding_save)).performClick()
        rule.waitForIdle()

        val (draftId, input) = api.releases.single()
        assertEquals(DRAFT_ID, draftId)
        assertEquals(listOf(UUID.fromString(GOAL_ID)), input.goalIds)
        assertTrue(api.archived.isEmpty())
        assertEquals(1, api.revisions.size)
    }

    @Test
    fun aGuestWhoUsedTheirLastGoalCanResumeItAfterTryingToCorrectIt() {
        hasAccount = false
        api.draft = understoodDraft(understanding = goalsUnderstanding(details = """{"onboardingId":"$DRAFT_ID","targetScore":"160"}"""))
        returnToConfirmedCard()
        val limit =
            buildJsonObject {
                put("period", "total")
                put("resource", "goal")
                put("tier", "guest")
            }
        api.refusal = ApiException(ApiError.Unavailable, "USAGE_LIMIT_REACHED", 403, buildJsonObject { put("limit", limit) })
        rule.onNodeWithText(appString(R.string.onboarding_edit)).performClick()
        val label = appString(R.string.onboarding_row_target_score)
        rule.onNodeWithContentDescription(appString(R.string.onboarding_edit_fact, label)).performClick()
        rule.onNodeWithContentDescription(label).performTextReplacement("170")
        rule.onNodeWithText(appString(R.string.onboarding_save)).performClick()

        rule.onNodeWithText(appString(R.string.onboarding_create_account)).assertExists()
        rule.onNodeWithText(appString(R.string.onboarding_done)).performClick()
        personalize().performClick()
        rule.runOnIdle { assertEquals(AppRoute.GoalSetup(GOAL_ID, personalize = true), navigator.currentRoute) }
        assertEquals(1, api.created.size)
        assertTrue(api.revisions.isEmpty())
        assertEquals(1, api.releases.size)
        assertTrue(api.archived.isEmpty())
    }

    @Test
    fun rewritingTheConfirmedWordsKeepsTheMaterialAndReplacesTheGoalOnce() {
        val source = draftSource("Exam notes")
        api.draft = understoodDraft(understanding = twoGoals()).copy(sources = listOf(source))
        val first = api.createResult.goals.single()
        api.createResult = api.createResult.copy(goals = listOf(first, first.copy(id = UUID.fromString(EXAM_GOAL_ID))))
        returnToConfirmedCard()
        rule.onNodeWithText(appString(R.string.onboarding_fix_something)).performClick()
        rule.onNode(hasSetTextAction()).performTextReplacement("Pass the California bar exam")
        assertTrue(api.releases.isEmpty())
        assertTrue(api.archived.isEmpty())
        rule.onNodeWithText(appString(R.string.onboarding_read_again)).performClick()
        rule.waitForIdle()

        assertTrue(api.releases.isEmpty())
        val input = requireNotNull(api.understandCalls.single().replacing)
        assertEquals(UUID.fromString(DRAFT_ID), input.draftId)
        assertEquals(listOf(GOAL_ID, EXAM_GOAL_ID).map(UUID::fromString), input.goalIds)
        assertTrue(api.archived.isEmpty())
        assertEquals(listOf(source.id), api.understandCalls.single().sourceIds)
        assertEquals("Pass the California bar exam", api.understandCalls.single().goal)
    }

    @Test
    fun losingTheRewriteReplyDoesNotReopenTheArchivedGoal() {
        api.draft = understoodDraft()
        returnToConfirmedCard()
        api.refusal = ApiException(ApiError.Unavailable)
        rule.runOnIdle { vm().rewrite(api.draft, "study statistics", "en") }
        rule.waitForIdle()
        api.refusal = null
        val fresh =
            api.createResult.goals
                .single()
                .copy(id = UUID.fromString(EXAM_GOAL_ID))
        api.createResult = api.createResult.copy(goals = listOf(fresh))
        personalize().performClick()
        rule.runOnIdle { assertEquals(AppRoute.GoalSetup(EXAM_GOAL_ID, personalize = true), navigator.currentRoute) }
        assertEquals(2, api.created.size)
    }

    @Test
    fun rewritingAfterThePlanWasRevealedCannotArchiveIt() {
        api.draft = understoodDraft()
        returnToConfirmedCard()
        api.draft = api.draft.copy(goalId = UUID.fromString(GOAL_ID))
        api.refusal = ApiException(ApiError.Unavailable, status = 409)
        rule.runOnIdle { vm().rewrite(api.draft, "study statistics", "en") }
        personalize().performClick()
        rule.runOnIdle { assertEquals(AppRoute.GoalSetup(GOAL_ID, personalize = true), navigator.currentRoute) }

        assertTrue(api.releases.isEmpty())
        assertEquals(1, api.created.size)
        assertTrue(api.archived.isEmpty())
        assertEquals(
            UUID.fromString(DRAFT_ID),
            api.understandCalls
                .single()
                .replacing
                ?.draftId,
        )
    }

    @Test
    fun aCardOpenedAgainWhileItsCreateWasOutSendsNoCreateBeforeItsDraftIsReadAgain() {
        api.draft = understoodDraft()
        api.createGate = CompletableDeferred()
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        personalize().performClick()
        rule.waitForIdle()

        api.draftGate = CompletableDeferred()
        leaveAndOpenAgain()
        personalize().performClick()
        rule.waitForIdle()

        assertEquals(1, api.created.size)
    }

    @Test
    fun aDraftReadAgainThatNamesTheGoalOpensItsSetupWithOneCreateSent() {
        api.draft = understoodDraft()
        api.createGate = CompletableDeferred()
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        personalize().performClick()
        rule.waitForIdle()

        val read = CompletableDeferred<Unit>()
        api.draftGate = read
        leaveAndOpenAgain()
        personalize().performClick()
        api.draft = understoodDraft().copy(goalId = java.util.UUID.fromString(GOAL_ID))
        read.complete(Unit)
        rule.waitForIdle()

        // The draft read again names the goal, so its setup opens as any made goal's does.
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
        personalize().performClick()
        rule.waitForIdle()

        api.refusal = null
        personalize().performClick()
        rule.waitForIdle()

        assertEquals(readsBefore + 1, api.drafts.size)
        assertEquals(1, api.created.size)
        read.complete(Unit)
        rule.waitForIdle()
        personalize().performClick()
        rule.waitForIdle()
        assertEquals(2, api.created.size)
    }

    @Test
    fun aDraftReadAgainThatFailsOffersTheReadAgainNotTheCreate() {
        api.draft = understoodDraft()
        api.createGate = CompletableDeferred()
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        personalize().performClick()
        rule.waitForIdle()

        api.draftFailure = ApiException(ApiError.Network)
        leaveAndOpenAgain()
        rule.waitForIdle()
        personalize().assertDoesNotExist()

        api.draftFailure = null
        rule.onNodeWithText(appString(R.string.generation_try_again)).performClick()
        rule.waitForIdle()
        personalize().performClick()
        rule.waitForIdle()
        assertEquals(2, api.created.size)
    }

    @Test
    fun aRefusedCreateGivesBackItsUse() {
        api.draft = understoodDraft()
        api.refusal = ApiException(ApiError.Network)
        show(AppRoute.StartGoal(draftId = DRAFT_ID))
        personalize().performClick()
        rule.waitForIdle()

        rule.onNodeWithContentDescription(appString(R.string.navigation_back)).assertIsEnabled()
        rule.runOnUiThread { backDispatcher.onBackPressed() }
        rule.onNodeWithText(appString(R.string.onboarding_learn_title)).assertIsDisplayed()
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
        """,{"cutoff":null,"examDates":[],"subjectIsDiscipline":true,"draft":{"kind":"learn","language":"en","prompt":"learn statistics","title":"Learn statistics","details":{}}}]}""",
    )
