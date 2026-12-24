package com.zoonk.android.feature.conversation

import androidx.activity.ComponentActivity
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.livecall.learnerSays
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.api.models.LanguageConversationUnit
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.UUID

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class CallResultScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val harness = ConversationHarness()

    private fun shot(name: String) {
        compose.mainClock.advanceTimeBy(5000)
        compose.waitForIdle()
        val file = File("/tmp/out/android-$name.png")
        file.parentFile?.mkdirs()
        val bitmap = compose.onRoot().captureRender().asAndroidBitmap()
        file.outputStream().use { bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) }
    }

    @Test
    @Config(qualifiers = "pt-rBR-w411dp-h891dp-xhdpi")
    fun pictures() {
        harness.api.stored =
            harness.api.stored.copy(unit = LanguageConversationUnit(UUID.randomUUID(), "No café"), goalId = UUID.randomUUID())
        harness.show(compose)
        harness.goLive(compose)
        harness.transport.onEvent(learnerSays("Un café, por favor."))
        compose.onNodeWithContentDescription(appString(R.string.conversation_end)).tapForRender()
        compose.waitForIdle()
        compose.onNodeWithText(appString(R.string.conversation_review)).tapForRender()
        compose.waitForIdle()
        compose.onNodeWithText(appString(R.string.steps_continue)).tapForRender()
        compose.waitForIdle()
        shot("result")
        compose.onNodeWithText(appString(R.string.steps_continue)).tapForRender()
        compose.waitForIdle()
        shot("stage")
    }
}
