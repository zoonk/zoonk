package com.zoonk.android.feature.account

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.FakePasskeys
import com.zoonk.android.data.FakeSessionApi
import com.zoonk.android.data.MemoryCredentials
import com.zoonk.android.data.PasskeyAnswer
import com.zoonk.android.data.SessionStore
import com.zoonk.android.ui.HostSheets
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.testing.registerTestActivity
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** A passkey's prompt opens once and its answer shows though the window changes meanwhile; after the learner left, neither does. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class PasskeyWindowTest {
    @get:Rule
    val rule: ComposeTestRule = createEmptyComposeRule()

    @get:Rule
    val folder = TemporaryFolder()

    private val device = FakePasskeys().apply { asksForWindow = true }
    private lateinit var scenario: ActivityScenario<PasskeyTestActivity>

    @After
    fun close() = scenario.close()

    @Test
    fun anAnswerThatArrivesWhileTheWindowWidensAndNarrowsShowsOnce() {
        val signIn = launch()
        signIn.startPasskey()
        rule.waitForIdle()

        setWindowQualifiers("w1280dp-h900dp")
        scenario.recreate()
        setWindowQualifiers("w411dp-h891dp")
        scenario.recreate()
        assertEquals(SignInWork.Passkey, signIn.work)
        device.signAnswer.complete(PasskeyAnswer.NoneHere)
        rule.waitForIdle()

        assertEquals(1, device.hosts.size)
        assertEquals(AccountFailure.NoPasskeyHere, signIn.failure)
        PasskeyTest.visible = false
        rule.waitForIdle()
        PasskeyTest.visible = true
        rule.waitForIdle()
        assertNull(signIn.failure)
    }

    @Test
    fun anAnswerThatArrivesAfterTheLearnerLeftShowsNothingOnReturn() {
        val signIn = launch()
        signIn.startPasskey()
        rule.waitForIdle()

        PasskeyTest.visible = false
        rule.waitForIdle()
        device.signAnswer.complete(PasskeyAnswer.NoneHere)
        rule.waitForIdle()
        PasskeyTest.visible = true
        rule.waitForIdle()

        assertEquals(1, device.closed)
        assertNull(signIn.failure)
        assertNull(signIn.work)
        assertFalse(device.hosts.single().isDestroyed)
    }

    private fun launch(): SignInViewModel {
        registerTestActivity<PasskeyTestActivity>()
        val main = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val sessions =
            SessionStore(
                FakeSessionApi(),
                MemoryCredentials(),
                DraftStore(folder.newFolder(), main),
                onChange = { _, _ -> },
                clearCredentialState = {},
            )
        runBlocking { sessions.restore() }
        val cache = AppCache(sessions, main)
        PasskeyTest.visible = true
        PasskeyTest.make = {
            SignInViewModel(
                AccountStore(FakeAccountApi(), sessions, cache),
                PasskeyStore(FakePasskeyApi(), device, sessions, cache),
                sessions,
                SavedStateHandle(),
            )
        }
        scenario = ActivityScenario.launch(PasskeyTestActivity::class.java)
        rule.waitForIdle()
        return PasskeyTest.signIn
    }
}

/** What outlives [PasskeyTestActivity]'s recreations, as the app's container does. */
object PasskeyTest {
    /** False while the learner is away from the login screen, its view model kept. */
    var visible by mutableStateOf(true)
    lateinit var make: () -> SignInViewModel
    lateinit var signIn: SignInViewModel
}

class PasskeyTestActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            ZoonkTheme {
                if (PasskeyTest.visible) {
                    val signIn = viewModel { PasskeyTest.make() }
                    PasskeyTest.signIn = signIn
                    VisitOf(signIn.visit)
                    HostSheets(signIn.window)
                }
            }
        }
    }
}
