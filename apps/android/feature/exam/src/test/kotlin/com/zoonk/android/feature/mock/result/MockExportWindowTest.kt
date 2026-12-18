package com.zoonk.android.feature.mock.result

import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.ProviderInfo
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.performClick
import androidx.core.content.FileProvider
import androidx.core.content.IntentCompat
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.app.rememberWindowSnackbars
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.mock.runner.FakeMockRunApi
import com.zoonk.android.feature.mock.runner.MockRunStore
import com.zoonk.android.feature.mock.runner.MockScreen
import com.zoonk.android.feature.mock.runner.RUN_BLOCK
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.io.File

/**
 * A mock's file opens the share sheet once, though the window changes width, both ways, while it's prepared; one
 * ready, or failed, after the learner left the result shows nothing.
 */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class MockExportWindowTest {
    @get:Rule
    val rule: ComposeTestRule = createEmptyComposeRule()

    @get:Rule
    val folder = TemporaryFolder()

    private val application = RuntimeEnvironment.getApplication()
    private lateinit var scenario: ActivityScenario<MockExportTestActivity>

    @After
    fun close() = scenario.close()

    @Test
    fun aFilePreparedWhileTheWindowWidensAndNarrowsIsSharedOnce() {
        val held = export(file())

        recreateBothWays()
        held.complete(Unit)
        rule.waitForIdle()

        val chooser = shadowOf(application).nextStartedActivity
        val sent = IntentCompat.getParcelableExtra(chooser, Intent.EXTRA_INTENT, Intent::class.java)!!
        val uri = IntentCompat.getParcelableExtra(sent, Intent.EXTRA_STREAM, Uri::class.java)!!
        assertEquals("content://${application.packageName}.files/mock-exports/zoonk-enem-mock-2.json", uri.toString())
        assertNull(shadowOf(application).nextStartedActivity)
    }

    @Test
    fun aFailureWhileTheWindowWidensAndNarrowsIsSaidOnce() {
        val held = export(null)

        recreateBothWays()
        held.complete(Unit)
        rule.waitForIdle()

        assertEquals(1, shownFailures())
    }

    @Test
    fun aFileReadyAfterTheLearnerLeftOpensNothing() {
        val held = export(file())

        leaveUntil(held)

        assertNull(shadowOf(application).nextStartedActivity)
    }

    @Test
    fun aFailureAfterTheLearnerLeftSaysNothing() {
        val held = export(null)

        leaveUntil(held)

        assertEquals(0, shownFailures())
    }

    private fun recreateBothWays() {
        setWindowQualifiers("w1280dp-h900dp")
        scenario.recreate()
        rule.waitForIdle()
        setWindowQualifiers("w411dp-h891dp")
        scenario.recreate()
        rule.waitForIdle()
    }

    private fun leaveUntil(held: CompletableDeferred<Unit>) {
        MockExportTest.visible = false
        rule.waitForIdle()
        held.complete(Unit)
        rule.waitForIdle()
        MockExportTest.visible = true
        rule.waitForIdle()
    }

    /** How many times the failure is said, each dismissed in turn. */
    private fun shownFailures(): Int {
        var shown = 0
        while (true) {
            val snackbar = MockExportTest.snackbars.currentSnackbarData ?: return shown
            assertEquals(appString(R.string.settings_download_failed), snackbar.visuals.message)
            shown++
            snackbar.dismiss()
            rule.waitForIdle()
        }
    }

    private fun file(): File =
        File(application.cacheDir, "mock-exports/zoonk-enem-mock-2.json").apply {
            parentFile!!.mkdirs()
            writeText("{}")
        }

    /** A finished mock's result with Export pressed, its answer ([exported], or a failure) held until the returned call completes. */
    private fun export(exported: File?): CompletableDeferred<Unit> {
        val packages = shadowOf(application.packageManager)
        packages.addOrUpdateActivity(
            ActivityInfo().apply {
                name = MockExportTestActivity::class.java.name
                packageName = application.packageName
            },
        )
        // As the app's manifest declares it, with the app's own shared folders.
        packages.addOrUpdateProvider(
            ProviderInfo().apply {
                name = FileProvider::class.java.name
                packageName = application.packageName
                authority = "${application.packageName}.files"
                grantUriPermissions = true
                metaData = Bundle().apply { putInt("android.support.FILE_PROVIDER_PATHS", R.xml.shared_files) }
            },
        )
        val held = CompletableDeferred<Unit>()
        val api =
            FakeMockRunApi(finishedMock()).also {
                it.exported = exported
                it.exportGate = held
            }
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        MockExportTest.visible = true
        MockExportTest.app = AppContainer.preview(application)
        MockExportTest.store =
            MockRunStore(api, AppCache(FakeSession(AuthenticatedSession("ana", "token", "local")), scope), DraftStore(folder.root, scope)) {
                "UTC"
            }
        scenario = ActivityScenario.launch(MockExportTestActivity::class.java)
        rule.waitForIdle()
        rule.onNodeWithContentDescription(appString(R.string.mock_result_export)).performClick()
        rule.waitForIdle()
        // The test's own activity is the first one started.
        shadowOf(application).clearNextStartedActivities()
        return held
    }
}

/** What outlives [MockExportTestActivity]'s recreations, as the app's container does. */
object MockExportTest {
    /** False while the learner is away from the result, its view models kept, as a task over it keeps them. */
    var visible by mutableStateOf(true)
    lateinit var app: AppContainer
    lateinit var store: MockRunStore
    lateinit var snackbars: SnackbarHostState
}

class MockExportTestActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            ZoonkTheme {
                val navigator = rememberAppNavigator()
                val snackbars = rememberWindowSnackbars(MockExportTest.app)
                MockExportTest.snackbars = snackbars
                CompositionLocalProvider(LocalSnackbarHostState provides snackbars) {
                    if (MockExportTest.visible) MockScreen(AppRoute.Mock(RUN_BLOCK), MockExportTest.app, navigator, MockExportTest.store)
                }
            }
        }
    }
}
