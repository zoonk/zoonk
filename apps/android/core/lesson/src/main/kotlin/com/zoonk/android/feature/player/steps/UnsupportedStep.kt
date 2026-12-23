package com.zoonk.android.feature.player.steps

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.UpdateButton
import com.zoonk.android.ui.components.glyphInk

/**
 * Main's `TaskStopMessage`: what a lesson screen says in place of its content (a refused run, a screen the app can't show), start
 * aligned at the column's top: a mark, the title in `text-title` and at most one line in the body's size, its way on in the bar.
 */
@Composable
fun LessonMessage(
    @DrawableRes icon: Int,
    title: String,
    description: String?,
    modifier: Modifier = Modifier,
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(24.dp)) {
        Icon(
            painterResource(icon),
            contentDescription = null,
            modifier = Modifier.glyphInk(icon),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            StepTitle(title)
            description?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
        }
    }
}

/** A screen this version can't show: Continue passes it without counting against the learner, and an update lets them do it. */
@Composable
internal fun UnsupportedStepView() {
    Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
        LessonMessage(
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
