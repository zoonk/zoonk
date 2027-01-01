package com.zoonk.schools.today

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.schools.data.NoDay
import com.zoonk.schools.data.TodayStore
import com.zoonk.schools.files.FileToSend
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.time.Instant

@RunWith(AndroidJUnit4::class)
class HowItWentSheetTest {
    @get:Rule
    val rule = createComposeRule()

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    @After
    fun stop() = scope.cancel()

    @Test
    fun `an open note and photos survive when the clock takes the class off the cover`() {
        val cache = AppCache(FakeSession(AuthenticatedSession(ANA, "token-a", "local-a")), scope)
        val model = HowItWentViewModel(TodayStore(NoDay, cache))
        val meetings = listOf(meeting("6A", "08:00", "09:00", taken = true))
        var now by mutableStateOf(Instant.parse("2026-12-24T08:55:00Z"))
        val key = pickNow(meetings, now).current.single().meetingKey

        rule.setContent {
            ZoonkTheme {
                pickNow(meetings, now).meetingForNote(key)?.let {
                    HowItWentSheet(it, model, takesPhotos = true, onClose = {})
                }
            }
        }
        rule.onNode(hasSetTextAction()).performTextInput("Start with the kites")
        rule.runOnIdle {
            model.take(FileToSend("board", "image/jpeg", byteArrayOf(1)))
        }
        rule.runOnIdle {
            now = now.plusSeconds(300)
            assertEquals(0, pickNow(meetings, now).current.size)
        }
        rule.onNodeWithText("Start with the kites").assertExists()
        rule.runOnIdle { assertEquals(listOf("board"), model.photos.map { it.file.name }) }
    }
}
