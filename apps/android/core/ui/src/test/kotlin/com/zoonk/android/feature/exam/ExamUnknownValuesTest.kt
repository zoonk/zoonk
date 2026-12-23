package com.zoonk.android.feature.exam

import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.unknownValue
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.ExamMoment
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ExamUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun anItemThisBuildDoesNotKnowIsLeftOffTheExamsChecklist() {
        val items = unknownValue<ExamMoment>("ExamMoment.checklist").checklist + ExamMoment.Checklist.DOCUMENTS

        compose.setContent { ZoonkTheme { ExamChecklist(items, tools = emptyList()) } }

        compose.onNodeWithText(appString(R.string.exam_checklist_documents)).assertExists()
        compose.onNodeWithText(appString(R.string.exam_checklist_count, 0, 1)).assertExists()
        compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.ToggleableState)).assertCountEquals(1)
    }
}
