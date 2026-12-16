package com.zoonk.android.feature.country

import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextClearance
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.io.IOException

@RunWith(AndroidJUnit4::class)
class CountrySheetTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aSearchKeepsTheFailedListsRetryUntilTheListLoads() {
        var offline = true
        val cache =
            AppCache(
                FakeSession(AuthenticatedSession("ana", "token", "local")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            )
        val countries =
            CountryStore(
                { if (offline) throw IOException("offline") else listOf(CountryChoice("BR", "Brazil"), CountryChoice("PT", "Portugal")) },
                cache,
            )
        compose.setContent {
            ZoonkTheme {
                CompositionLocalProvider(LocalCountryCatalog provides countries.catalog) {
                    CountrySheet("Country", listOf(CountryChoice("BR", "Brazil")), "en", "BR", {}, {})
                }
            }
        }

        compose.onNode(hasSetTextAction()).performTextInput("Portugal")
        compose.onNodeWithText(appString(R.string.country_no_match)).assertDoesNotExist()
        compose.onNodeWithText(appString(R.string.country_load_failed)).assertExists()

        offline = false
        compose.onNodeWithText(appString(R.string.load_failed_try_again)).performClick()
        compose.waitForIdle()
        compose.onNode(hasText("Portugal") and !hasSetTextAction()).assertExists()
        compose.onNodeWithText(appString(R.string.country_load_failed)).assertDoesNotExist()

        compose.onNode(hasSetTextAction()).performTextClearance()
        compose.onNodeWithText("Brazil").assertIsSelected()
        compose.onNode(hasSetTextAction()).performTextInput("Bra")
        compose.onNodeWithText("Brazil").assertIsSelected()
    }
}
