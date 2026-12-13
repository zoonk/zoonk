package com.zoonk.android.feature.conversation

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.util.UUID

private val MOCK: UUID = UUID.fromString("00000000-0000-4000-8000-0000000000f1")
private const val NO_ESTIMATE = """{"brainPower":0,"passed":false,"spokenSeconds":120,"stars":0,"feedback":null}"""

@RunWith(AndroidJUnit4::class)
class ExamTaskTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val harness = ConversationHarness()

    private fun show() = compose.setContent { ZoonkTheme { harness.Conversation() } }

    @Test
    fun aTaskOfAMockStillRunningGoesBackToThatMock() {
        harness.api.stored = examConversation(harness.id, NO_ESTIMATE).copy(runningMockId = MOCK)
        show()
        compose.waitForIdle()

        assertEquals(1, harness.closed)
        assertEquals(listOf<AppRoute>(AppRoute.Mock(MOCK.toString())), harness.opened)
    }

    @Test
    fun aTaskReadWhileItsMockRanOpensOnItsResultOnceTheMockHasEnded() {
        val ended = examConversation(harness.id, NO_ESTIMATE)
        harness.store.conversation(harness.id).replace(ended.copy(runningMockId = MOCK))
        harness.api.stored = ended
        show()
        compose.waitForIdle()

        assertEquals(0, harness.closed)
        assertEquals(emptyList<AppRoute>(), harness.opened)
    }

    @Test
    fun anotherTryOnlyOpensTheTaskPreview() {
        harness.api.stored = examConversation(harness.id, NO_ESTIMATE)
        show()
        compose.onNodeWithText(appString(R.string.conversation_try_again)).performClick()
        compose.waitForIdle()
        assertEquals(0, harness.api.starts.size)
        assertEquals(0, harness.api.preparations.size)
        assertEquals("examSpeaking", (harness.opened.single() as AppRoute.Call).kind)
    }
}
