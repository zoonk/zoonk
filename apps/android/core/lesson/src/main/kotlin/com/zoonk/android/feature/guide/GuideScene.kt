package com.zoonk.android.feature.guide

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.activities.PracticeWork
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.steps.StepPicture
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.ui.components.PictureFrame
import com.zoonk.api.models.GuideBlock

@Composable
internal fun GuideScene(
    scene: List<GuideBlock>,
    step: LessonStep,
    taps: BlockTaps,
    control: ToolControl?,
    free: PracticeWork?,
    navigator: AppNavigator?,
) {
    if (scene.isEmpty()) return
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        scene.forEach { block ->
            when (block) {
                is GuideBlock.GuideAmountsValue -> AmountsBlock(block.value)
                is GuideBlock.GuideCodeValue -> CodeBlock(block.value)
                is GuideBlock.GuideFactsValue -> FactsBlock(block.value)
                is GuideBlock.GuidePassageValue -> PassageBlock(block.value, taps)
                is GuideBlock.GuidePictureValue -> StepPicture(step, PictureFrame.Question)
                is GuideBlock.GuideRowsValue -> RowsBlock(block.value, taps)
                is GuideBlock.GuideScreenValue -> ScreenBlock(block.value)
                is GuideBlock.GuideTableValue -> TableBlock(block.value, taps)
                is GuideBlock.GuideToolValue -> ToolBlock(block.value, step, control, taps, free, navigator)
                is GuideBlock.GuideBlockUnknownValue -> Unit
            }
        }
    }
}
