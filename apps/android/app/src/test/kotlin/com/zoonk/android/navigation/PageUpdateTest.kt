package com.zoonk.android.navigation

import android.content.Context
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.navigation3.runtime.NavEntry
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.WithPageReads
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.recode
import com.zoonk.android.feature.questions.QuestionFormat
import com.zoonk.android.feature.update.AppUpdates
import com.zoonk.android.feature.update.LocalAppUpdates
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.WithStatusAction
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.io.IOException

@RunWith(AndroidJUnit4::class)
class PageUpdateTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun updateComesOnlyOnceTheStoreHasOneAndMovesNothing() {
        var answer = CompletableDeferred<Boolean?>()
        var visit by mutableIntStateOf(0)
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val preferences = compose.activity.getSharedPreferences(AppUpdates.FILE, Context.MODE_PRIVATE)
        val updates = AppUpdates(preferences, "2.13.0", store = { answer.await() }, scope)
        val newer = AppCache(FakeSession(null), scope).resource(Audience.Everyone) { "aNewFormat".recode<String, QuestionFormat>() }

        compose.setContent {
            CompositionLocalProvider(LocalAppUpdates provides updates) {
                ZoonkTheme {
                    WithPageReads {
                        val state by newer.collectShown()
                        key(visit) {
                            WithStatusAction(enabled = true) { bar ->
                                Column {
                                    Box(Modifier.weight(1f)) { if (state is LoadState.Failed) LoadFailedMessage(onRetry = {}) }
                                    Box(Modifier.testTag("bar")) { bar?.invoke() }
                                }
                            }
                        }
                    }
                }
            }
        }

        val words = compose.onNodeWithText(appString(R.string.cannot_show_yet))
        val update = compose.onNodeWithText(appString(R.string.player_update_app))

        fun places() = listOf(words, compose.onNodeWithTag("bar")).map { it.fetchSemanticsNode().boundsInRoot }

        for (inStore in listOf(false, null, true)) {
            val before = places()
            update.assertDoesNotExist()

            answer.complete(inStore)
            compose.waitForIdle()
            if (inStore == true) update.assertIsDisplayed() else update.assertDoesNotExist()
            assertEquals(before, places())

            if (inStore != true) {
                answer = CompletableDeferred()
                visit++
                compose.waitForIdle()
            }
        }
    }

    @Test
    fun aPageThatOnlyANewerBuildCanReadSaysSoWithoutPassingTheReasonAlong() {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val cache = AppCache(FakeSession(null), scope)
        var offline = true
        val newer = cache.resource(Audience.Everyone) { "aNewFormat".recode<String, QuestionFormat>() }
        val other = cache.resource(Audience.Everyone) { if (offline) throw IOException("offline") else "content" }

        compose.setContent {
            val navigator = rememberAppNavigator()
            val app = AppContainer.preview(compose.activity)
            val page =
                gatedEntries(
                    { key ->
                        NavEntry(key) {
                            val state by newer.collectShown()
                            other.collectShown()
                            if (state is LoadState.Failed) LoadFailedMessage(onRetry = { scope.launch { other.refresh() } })
                        }
                    },
                    remember { mutableStateOf(LearnerAccess.Visitor) },
                    app,
                    navigator,
                )
            ZoonkTheme { page(AppRoute.Help).Content() }
        }

        // Another try can still fix one of its reads.
        compose.onNodeWithText(appString(R.string.cannot_show_yet)).assertDoesNotExist()
        offline = false
        compose.onNodeWithText(appString(R.string.load_failed_try_again)).performClick()

        compose.onNodeWithText(appString(R.string.cannot_show_yet)).assertExists()
        compose.onNodeWithText(appString(R.string.load_failed_try_again)).assertDoesNotExist()
    }
}
