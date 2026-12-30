package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.components.StopMessage
import com.zoonk.android.ui.components.UpdateButton

/** A screen this version can't show: Continue passes it without counting against the learner, and an update lets them do it. */
@Composable
internal fun UnsupportedStepView() {
    Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
        StopMessage(
            R.drawable.ic_mobile_arrow_down,
            stringResource(R.string.cannot_show_yet),
            stringResource(R.string.player_unsupported_description),
        )
        UpdateButton()
    }
}

/**
 * The one place the app decides it can't show a screen: one it couldn't read ([StepContent.Unsupported] from the load) and an
 * interaction whose canvas it doesn't have both play as the placeholder, so no lesson, explanation or practice is refused for it.
 */
fun LessonStep.forThisApp(): LessonStep =
    when (val content = content) {
        is StepContent.Activity -> {
            if (content.isPlayable) {
                this
            } else {
                LessonStep(
                    id,
                    skillId,
                    StepContent.Unsupported(id),
                    position = position,
                )
            }
        }

        else -> {
            this
        }
    }

val LessonStep.isUnsupported: Boolean get() = content is StepContent.Unsupported
