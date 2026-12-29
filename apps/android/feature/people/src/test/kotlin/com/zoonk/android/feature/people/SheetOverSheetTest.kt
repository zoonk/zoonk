package com.zoonk.android.feature.people

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.knownValue
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.registerTestActivity
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.OwnPage
import org.junit.After
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** What was typed in "Edit your page" is still there after a look at the photo, though the window changed width under it. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class SheetOverSheetTest {
    @get:Rule
    val rule: ComposeTestRule = createEmptyComposeRule()

    private lateinit var scenario: ActivityScenario<SheetOverSheetActivity>

    @After
    fun close() = scenario.close()

    @Test
    fun whatWasTypedWaitsUnderThePhoto() {
        registerTestActivity<SheetOverSheetActivity>()
        SheetOverSheet.app = AppContainer.preview(RuntimeEnvironment.getApplication())
        scenario = ActivityScenario.launch(SheetOverSheetActivity::class.java)
        SheetOverSheet.pages.open(PageSheet.Details)
        rule.onNode(hasText(appString(R.string.people_line)) and hasSetTextAction()).performTextInput(TYPED)
        rule.onNodeWithText(appString(R.string.people_choose_photo)).performClick()
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.people_your_photo)).assertExists()

        setWindowQualifiers("w1280dp-h900dp")
        scenario.recreate()
        rule.waitForIdle()
        SheetOverSheet.pages.close()
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.people_your_photo)).assertDoesNotExist()
        rule.onNodeWithText(TYPED).assertExists()
    }
}

private const val TYPED = "I teach nurses in Recife"

object SheetOverSheet {
    lateinit var app: AppContainer
    internal lateinit var pages: OwnPageViewModel
}

class SheetOverSheetActivity : ComponentActivity() {
    private val page = knownValue<OwnPage>("OwnPage.state").copy(photoState = OwnPage.PhotoState.NEEDS_UPLOAD)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            ZoonkTheme {
                val pages = rememberOwnPage(SheetOverSheet.app)
                SheetOverSheet.pages = pages
                OwnPageSheets(page, pages, SheetOverSheet.app, rememberAppNavigator())
            }
        }
    }
}
