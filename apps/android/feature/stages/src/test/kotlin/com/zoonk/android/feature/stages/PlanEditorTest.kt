package com.zoonk.android.feature.stages

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h2000dp")
class PlanEditorTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private var latest by mutableStateOf<EditorChange?>(null)

    private fun show() {
        val summary = learnerSummary()
        val page = PlanPageState(summary.goals.first(), plan(), summary)
        compose.setContent {
            ZoonkTheme {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.BottomCenter) {
                    Column { PlanEditorBody(page.editorState(), PlanEdits(latest = latest)) }
                }
            }
        }
    }

    @Test
    fun aSaveKeepsTheSettingsInPlaceAndUndoInReach() {
        show()
        val row = compose.onNodeWithText(appString(R.string.session_block_review))
        val before = row.fetchSemanticsNode().boundsInRoot
        compose.runOnIdle { latest = EditorChange(planChange()) }
        assertEquals(before, row.fetchSemanticsNode().boundsInRoot)
        compose.onNodeWithContentDescription(appString(R.string.plan_undo)).assertIsDisplayed()
    }
}
