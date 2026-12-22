package com.zoonk.android.navigation

import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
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
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.recode
import com.zoonk.android.feature.questions.QuestionFormat
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.io.IOException

@RunWith(AndroidJUnit4::class)
class PageUpdateTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aPageThatOnlyANewerBuildCanReadSaysToUpdateWithoutPassingTheReasonAlong() {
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
                    mutableStateOf(LearnerAccess.Visitor),
                    app,
                    navigator,
                )
            ZoonkTheme { page(AppRoute.Help).Content() }
        }

        // Another try can still fix one of its reads.
        compose.onNodeWithText(appString(R.string.load_failed_update)).assertDoesNotExist()
        offline = false
        compose.onNodeWithText(appString(R.string.load_failed_try_again)).performClick()

        compose.onNodeWithText(appString(R.string.load_failed_update)).assertExists()
        compose.onNodeWithText(appString(R.string.player_update_app)).assertExists()
        compose.onNodeWithText(appString(R.string.load_failed_try_again)).assertDoesNotExist()
    }
}
