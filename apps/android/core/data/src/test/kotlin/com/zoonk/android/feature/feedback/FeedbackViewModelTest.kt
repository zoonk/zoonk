package com.zoonk.android.feature.feedback

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.FakeSession
import com.zoonk.api.models.FeedbackSubmission
import com.zoonk.api.models.FeedbackSubmissionContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

@OptIn(ExperimentalCoroutinesApi::class)
class FeedbackViewModelTest {
    private val sent = mutableListOf<FeedbackSubmission>()
    private var reachable = true
    private val sender =
        FeedbackSender({ _, submission ->
            if (!reachable) throw IOException("offline")
            sent += submission
        }, FakeSession(null))
    private val saveTarget = FeedbackTarget("level-test-question", reportType = FeedbackSubmissionContext.ReportType.SAVE_FAILURE)

    @After
    fun reset() = Dispatchers.resetMain()

    @Test
    fun aSaveReportSendsWithoutAReplyEmail() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            val form = FeedbackViewModel(sender, saveTarget, "I couldn't save my answers.", handle = SavedStateHandle())
            form.emailField.setTextAndPlaceCursorAtEnd("   ")

            assertTrue(form.canSend(null))
            form.send(null)
            advanceUntilIdle()

            val submission = sent.single()
            assertNull(submission.email)
            assertEquals("I couldn't save my answers.", submission.message)
            assertEquals(FeedbackSubmissionContext.ReportType.SAVE_FAILURE, submission.context?.reportType)
            assertEquals("level-test-question", submission.context?.screen)
            assertEquals(FeedbackStatus.Sent, form.status)
        }

    @Test
    fun aMalformedReplyEmailBlocksASaveReport() =
        runTest {
            val form = FeedbackViewModel(sender, saveTarget, "My answers won't save.", handle = SavedStateHandle())
            for (email in listOf("invalid", "learner@", "learner@example", "learner @example.com")) {
                form.emailField.setTextAndPlaceCursorAtEnd(email)
                assertFalse(form.canSend(null))
                form.send(null)
            }
            assertTrue(sent.isEmpty())
        }

    @Test
    fun regularFeedbackStillRequiresAReplyEmail() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            val form = FeedbackViewModel(sender, FeedbackTarget("support"), handle = SavedStateHandle())
            form.messageField.setTextAndPlaceCursorAtEnd("The timer skips a second.")
            assertFalse(form.canSend(null))
            form.send(null)
            assertTrue(sent.isEmpty())

            form.emailField.setTextAndPlaceCursorAtEnd(" learner@example.com ")
            assertTrue(form.canSend(null))
            form.send(null)
            advanceUntilIdle()
            assertEquals("learner@example.com", sent.single().email)
            assertNull(sent.single().context?.reportType)
        }

    @Test
    fun anAccountReportUsesTheAccountEmail() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            val form = FeedbackViewModel(sender, saveTarget, "My answers won't save.", handle = SavedStateHandle())
            form.send("account@example.com")
            advanceUntilIdle()
            assertEquals("account@example.com", sent.single().email)
        }

    @Test
    fun aFailedReportKeepsTheEditedMessageForRetry() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            val form = FeedbackViewModel(sender, saveTarget, "My answers won't save.", handle = SavedStateHandle())
            form.messageField.setTextAndPlaceCursorAtEnd("The second answer still won't save.")
            reachable = false
            form.send(null)
            advanceUntilIdle()
            assertEquals(FeedbackStatus.Failed, form.status)
            assertEquals("The second answer still won't save.", form.message)

            reachable = true
            form.send(null)
            advanceUntilIdle()
            assertEquals("The second answer still won't save.", sent.single().message)
            assertEquals(FeedbackStatus.Sent, form.status)
        }

    @Test
    fun thePickedHelpTopicIsSent() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            val form = FeedbackViewModel(sender, FeedbackTarget("support"), handle = SavedStateHandle(), topics = true)
            assertEquals(FeedbackSubmissionContext.Topic.QUESTION, form.topic)
            form.topic = FeedbackSubmissionContext.Topic.PROBLEM
            form.messageField.setTextAndPlaceCursorAtEnd("The timer skips a second.")
            form.send("account@example.com")
            advanceUntilIdle()

            assertEquals(FeedbackSubmissionContext.Topic.PROBLEM, sent.single().context?.topic)
            assertNull(FeedbackViewModel(sender, FeedbackTarget("support"), handle = SavedStateHandle()).topic)
        }

    @Test
    fun anAccountEmailWithAnApostropheCanSendFeedback() {
        val form = FeedbackViewModel(sender, FeedbackTarget("support"), handle = SavedStateHandle())
        form.messageField.setTextAndPlaceCursorAtEnd("The timer skips a second.")

        assertTrue(form.canSend("o'brien@example.com"))
    }

    @Test
    fun aTypedEmailWithAnApostropheCanSendFeedback() {
        val form = FeedbackViewModel(sender, FeedbackTarget("support"), handle = SavedStateHandle())
        form.messageField.setTextAndPlaceCursorAtEnd("The timer skips a second.")
        form.emailField.setTextAndPlaceCursorAtEnd("o'brien@example.com")

        assertTrue(form.canSend(null))
    }

    @Test
    fun typedEmailsTheServerRejectsStayBlocked() {
        val form = FeedbackViewModel(sender, FeedbackTarget("support"), handle = SavedStateHandle())
        form.messageField.setTextAndPlaceCursorAtEnd("The timer skips a second.")
        for (email in listOf("name@gmail.com.", "name@gmail..com", "joão@gmail.com")) {
            form.emailField.setTextAndPlaceCursorAtEnd(email)
            assertFalse(email, form.canSend(null))
        }
    }

    @Test
    fun aSaveReportStillNeedsAMessage() {
        val form = FeedbackViewModel(sender, saveTarget, "My answers won't save.", handle = SavedStateHandle())
        form.messageField.setTextAndPlaceCursorAtEnd(" ")
        assertFalse(form.canSend(null))
    }
}
