package com.zoonk.android.feature.language

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.unknownValue
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.LanguageProgress
import com.zoonk.api.models.LanguageSkillLevel
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class SkillLevelsUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aSkillThisBuildDoesNotKnowHasNoRowAndANewTrendIsLeftOut() {
        val newSkill = unknownValue<LanguageSkillLevel>("LanguageSkillLevel.skill").copy(label = "C2")
        val newTrend =
            unknownValue<LanguageSkillLevel>("LanguageSkillLevel.trend").copy(label = "B1", skill = LanguageSkillLevel.Skill.READING)
        val progress = knownValue<LanguageProgress>("LanguageProgress.speakingMock").copy(levels = listOf(newSkill, newTrend))

        compose.setContent { ZoonkTheme { SkillLevelsCard(progress, ranges = emptyMap()) } }

        // The whole row's words: the estimate alone, with no trend after it.
        compose.onNodeWithContentDescription(appString(R.string.language_estimate_reading, "B1")).assertExists()
        compose.onNodeWithText("C2").assertDoesNotExist()
        compose.onNodeWithContentDescription("C2", substring = true).assertDoesNotExist()
    }
}
