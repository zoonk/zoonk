package com.zoonk.android.ui.components

import androidx.activity.ComponentActivity
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performSemanticsAction
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@OptIn(ExperimentalMaterial3Api::class)
@RunWith(AndroidJUnit4::class)
class ModalBottomSheetTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aSheetThatCannotCloseYetComesBackAndClosesOnceItCan() {
        var isOpen by mutableStateOf(true)
        var isSaving by mutableStateOf(true)
        rule.setContent {
            ZoonkTheme { if (isOpen) ModalBottomSheet(onDismissRequest = { if (!isSaving) isOpen = false }) { Text(WORDS) } }
        }
        dismiss()
        rule.onNodeWithText(WORDS).assertIsDisplayed()

        isSaving = false
        dismiss()
        assertEquals(false, isOpen)
        rule.onNodeWithText(WORDS).assertDoesNotExist()
    }

    private fun dismiss() {
        val scrim = rule.activity.getString(androidx.compose.ui.R.string.close_sheet)
        rule.onNode(hasContentDescription(scrim)).performSemanticsAction(SemanticsActions.OnClick)
        rule.waitForIdle()
    }

    private companion object {
        const val WORDS = "Saving"
    }
}
