package com.zoonk.android.feature.research

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.text.AnnotatedString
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
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GOAL_ID
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.UPLOAD_ID
import com.zoonk.android.feature.onboarding.pastedTitle
import com.zoonk.android.feature.onboarding.uploadAllowance
import com.zoonk.android.feature.onboarding.uploadAskOf
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.CreateUploadRequest
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.util.UUID

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class UploadRequestFlowTest {
    @get:Rule
    val rule: ComposeContentTestRule = createComposeRule()

    private val api = FakeOnboardingApi()
    private val goalId = UUID.fromString(GOAL_ID)
    private var request = uploadAskOf()
    private var allowance by mutableStateOf<AllowanceResponse?>(null)

    private fun show(readAllowance: (() -> AllowanceResponse)? = null) {
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        val uploads = readAllowance?.let { read -> cache.resource(Audience.SignedIn, setOf(DataDomain.Allowance)) { read() } }
        val store = OnboardingStore(api, cache, session, allowance = uploads) { SignInResult.SignedIn }
        rule.setContent {
            ZoonkTheme {
                UploadRequestNotice(
                    goalId,
                    request,
                    store,
                    visit = 0,
                    onCreateAccount = {},
                    onSubscribe = {},
                    allowance = allowance,
                )
            }
        }
        openRequest()
    }

    private fun openRequest() {
        rule.onNodeWithText(appString(R.string.research_notice_title)).performClick()
        rule.waitForIdle()
    }

    /** The words in the ask's box are the material: typed, then sent with the ask's own action. */
    private fun sendWords(text: String) {
        rule.onNode(hasSetTextAction()).performTextInput(text)
        rule.onNodeWithText(appString(R.string.conversation_send)).performClick()
        rule.waitForIdle()
    }

    private fun pasteLink() {
        rule.onNode(hasSetTextAction()).performTextInput("https://example.com/notice.pdf")
        rule.waitForIdle()
    }

    private fun uploadsLeft(left: Int) = rule.onNodeWithText(appPlural(R.plurals.onboarding_uploads_left, left, left.toString()))

    private fun thanks() = rule.onNodeWithText(appString(R.string.research_upload_thanks))

    @Test
    fun wordsTypedStayWhenTheUploadSheetIsReopened() {
        show()
        rule.onNode(hasSetTextAction()).performTextInput("Edital 2027")

        rule
            .onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsActions.Dismiss))
            .onFirst()
            .performSemanticsAction(SemanticsActions.Dismiss)
        rule.waitForIdle()
        openRequest()

        rule.onNodeWithText("Edital 2027").assertIsDisplayed()
    }

    @Test
    fun materialAddedInTheAskIsNotTheGoalsUntilItAnswersIt() {
        show()

        sendWords("Edital 2027")

        val text = (api.attachRequests.single() as CreateUploadRequest.CreateUploadRequestTextValue).value
        assertEquals(null, text.goalId)
        assertEquals(listOf(listOf(UUID.fromString(UPLOAD_ID))), api.researchAnswers)
    }

    @Test
    fun aDocumentCanStillBeSentAsTextAtTheFileLimit() {
        allowance = uploadAllowance(0)
        show()
        rule.onNode(hasSetTextAction()).performTextInput("Exam notice 2027")
        rule.onNodeWithText(appString(R.string.conversation_send)).performClick()
        rule.waitForIdle()

        val text = (api.attachRequests.single() as CreateUploadRequest.CreateUploadRequestTextValue).value.text
        assertEquals("Exam notice 2027", text)
        assertEquals(listOf(listOf(UUID.fromString(UPLOAD_ID))), api.researchAnswers)
    }

    @Test
    fun aLongPasteAfterTypedNotesSendsTheNotesWithIt() {
        val pasted = "Edital 2027, conteúdo programático. ".repeat(30)
        show()
        rule.onNode(hasSetTextAction()).performTextInput("Notes before the paste: ")
        rule.onNode(hasSetTextAction()).performTextInput(pasted)
        rule.onNode(hasSetTextAction()).assertDoesNotExist()
        val title = pastedTitle("Notes before the paste: $pasted".trim())
        rule.onNodeWithContentDescription(appString(R.string.onboarding_remove_material, title)).performClick()
        rule.onNode(hasSetTextAction()).assert(SemanticsMatcher.expectValue(SemanticsProperties.EditableText, AnnotatedString("")))
        rule.onNode(hasSetTextAction()).performTextInput("Notes before the paste: ")
        rule.onNode(hasSetTextAction()).performTextInput(pasted)
        rule.onNodeWithText(appString(R.string.conversation_send)).performClick()
        rule.waitForIdle()

        val text = (api.attachRequests.single() as CreateUploadRequest.CreateUploadRequestTextValue).value.text
        assertEquals("Notes before the paste: $pasted".trim(), text)
    }

    @Test
    fun notesTypedPastTheGoalsLimitAreKeptAndSentWhole() {
        val typed = List(240) { "mitosis$it " }
        val notes = typed.joinToString("")
        show()

        typed.forEach { rule.onNode(hasSetTextAction()).performTextInput(it) }

        assert(notes.length > 2000)
        rule.onNode(hasSetTextAction()).assert(SemanticsMatcher.expectValue(SemanticsProperties.EditableText, AnnotatedString(notes)))
        rule.onNodeWithText(appString(R.string.conversation_send)).performClick()
        rule.waitForIdle()

        val text = (api.attachRequests.single() as CreateUploadRequest.CreateUploadRequestTextValue).value.text
        assertEquals(notes.trim(), text)
    }

    @Test
    fun anAnswerThatDidntSaveKeepsTheAskAndSaysSo() {
        api.researchFailure = ApiException(ApiError.Unavailable)
        show()

        sendWords("Edital 2027")

        rule.onNodeWithText(appString(R.string.suggestion_save_failed)).assertIsDisplayed()
        thanks().assertDoesNotExist()
    }

    @Test
    fun anUploadWithNothingReadableIsNeverSentToResearch() {
        api.readStatuses = listOf("unreadable")
        show()

        sendWords("Edital 2027")

        val sheet = SemanticsMatcher.expectValue(SemanticsProperties.PaneTitle, appString(R.string.research_upload_label))
        val unread = hasText(appString(R.string.onboarding_material_unread_one, "Edital"))
        rule.onNode(unread and hasAnyAncestor(sheet)).assertIsDisplayed()
        thanks().assertDoesNotExist()
        assertEquals(emptyList<List<UUID>>(), api.researchAnswers)
    }

    @Test
    fun anUploadStillBeingReadBringsTheAskBackWhenNothingInItCanBeRead() {
        api.readStatuses = listOf("reading", "unreadable")
        show()

        sendWords("Edital 2027")
        thanks().assertIsDisplayed()
        rule.mainClock.advanceTimeBy(READ_CHECK_MS)
        rule.waitForIdle()

        thanks().assertDoesNotExist()
        rule.onNodeWithText(appString(R.string.onboarding_material_unread_one, "Edital")).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.onboarding_material_unread_one, "Edital")).performClick()
        rule.onNode(hasSetTextAction()).assertIsDisplayed()
    }

    @Test
    fun theSameUploadSentAgainIsFollowedUntilItsReadEndsAgain() {
        api.readStatuses = listOf("reading", "unreadable")
        show()

        sendWords("Edital 2027")
        rule.mainClock.advanceTimeBy(READ_CHECK_MS)
        rule.waitForIdle()

        rule.onNodeWithText(appString(R.string.onboarding_material_unread_one, "Edital")).performClick()
        val adding = CompletableDeferred<Unit>()
        api.attachGate = adding
        sendWords("Edital 2027")

        thanks().assertDoesNotExist()

        adding.complete(Unit)
        rule.waitForIdle()
        thanks().assertIsDisplayed()

        rule.mainClock.advanceTimeBy(READ_CHECK_MS)
        rule.waitForIdle()

        thanks().assertDoesNotExist()
        rule.onNodeWithText(appString(R.string.onboarding_material_unread_one, "Edital")).assertIsDisplayed()
        assertEquals(2, api.researchAnswers.size)
    }

    @Test
    fun aLinkCountsAgainstTheUploadsLeftAsItStartsAndOnceItLands() {
        allowance = uploadAllowance(3)
        api.attachGate = CompletableDeferred()
        show()

        pasteLink()
        uploadsLeft(2).assertIsDisplayed()

        api.attachGate?.complete(Unit)
        rule.waitForIdle()
        uploadsLeft(2).assertIsDisplayed()

        // The next read counts it itself.
        allowance = uploadAllowance(2)
        rule.waitForIdle()
        uploadsLeft(2).assertIsDisplayed()
    }

    @Test
    fun aLostResponseUsesTheLastUploadEvenWhenLearnStillShowsOneLeft() {
        allowance = uploadAllowance(1)
        api.attachFailure = ApiException(ApiError.Unavailable)
        show { uploadAllowance(if (api.attachRequests.isEmpty()) 1 else 0) }

        pasteLink()

        rule.onNodeWithContentDescription(appString(R.string.limit_uploads_day), substring = true).assertExists()
        rule.onNodeWithContentDescription(appString(R.string.onboarding_attach_material)).assertDoesNotExist()
    }

    @Test
    fun aFailedLinkLeavesTheUploadForItsRetry() {
        allowance = uploadAllowance(3)
        api.attachFailure = ApiException(ApiError.Unavailable)
        show()
        pasteLink()

        api.attachFailure = null
        api.attachGate = CompletableDeferred()
        pasteLink()

        uploadsLeft(2).assertIsDisplayed()
    }

    @Test
    fun aRefusedLinkGivesItsUploadBack() {
        allowance = uploadAllowance(3)
        api.attachFailure = ApiException(ApiError.Unavailable, code = "SLOW_DOWN", status = 429)
        show()
        pasteLink()

        api.attachFailure = null
        api.attachGate = CompletableDeferred()
        pasteLink()

        uploadsLeft(2).assertIsDisplayed()
    }
}

private const val READ_CHECK_MS = 3_000L
