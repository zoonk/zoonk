package com.zoonk.android.feature.today

import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Surface
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.session.todayResponse
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Review renders of Today's rebuild row in each state, on demand: `-Pzoonk.shots=<folder>`. No goldens. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class TodayRebuildScreenshots {
    @get:Rule
    val rule = createComposeRule()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h900dp-xxhdpi")
    fun phone() = render("phone")

    @Test
    @Config(qualifiers = "w411dp-h900dp-night-xxhdpi")
    fun phoneDark() = render("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        render("phone-font200")
    }

    private fun render(
        suffix: String,
        dark: Boolean = false,
    ) {
        val states = listOf("preparing", "failed", "limitReached", "signUpRequired")
        var shown by mutableStateOf(states.first())
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val cache = AppCache(FakeSession(AuthenticatedSession("ana", "token-a", "local-a")), scope)
        val viewModel = todayViewModel(cache, TodayStore(FakeTodayApi(emptyList()), cache, scope, timeZone = { "UTC" }), FakePlanApi())
        rule.setContent {
            val read = todayResponse("mid-block", "notice" to "rebuild", "rebuild" to shown).toRead()
            ZoonkTheme(darkTheme = dark) {
                Surface {
                    TodayNotice(
                        TodayNoticeState(read, settled = true, viewModel = viewModel, navigate = {}),
                        SuggestionLayout.Line,
                        Modifier.padding(16.dp),
                    )
                }
            }
        }
        states.forEach { state ->
            shown = state
            rule.waitForIdle()
            val file = File(folder, "today-rebuild-$state-$suffix.png").apply { parentFile?.mkdirs() }
            writeRender(file, rule.onRoot().captureRender().asAndroidBitmap())
        }
    }
}
