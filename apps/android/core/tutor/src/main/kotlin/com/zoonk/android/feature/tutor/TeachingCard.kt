package com.zoonk.android.feature.tutor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import com.zoonk.android.ui.components.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.plan.UndoRefusedText
import com.zoonk.android.feature.player.model.ExploredActivity
import com.zoonk.android.feature.player.model.lessonDrawing
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Skeleton
import com.zoonk.api.models.TeachingChange
import com.zoonk.api.models.TutorFigure

val LocalTutorDrawing = staticCompositionLocalOf<@Composable (ExploredActivity, String) -> Unit> { { _, _ -> } }

@Composable
private fun TutorFigure.checkedDrawing() =
    remember(this) {
        if (status == TutorFigure.Status.READY) content?.let { lessonDrawing(it) } else null
    }

@Composable
internal fun FigureFrame(figure: TutorFigure) {
    val drawing = figure.checkedDrawing()
    if (figure.status == TutorFigure.Status.DRAWING) {
        val waiting = stringResource(R.string.tutor_drawing)
        Column(
            Modifier
                .widthIn(max = TUTOR_CARD_MAX_WIDTH)
                .fillMaxWidth()
                .semantics { contentDescription = waiting }
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Skeleton(Modifier.fillMaxWidth(0.33f).height(16.dp))
            Skeleton(Modifier.fillMaxWidth(0.5f).height(72.dp))
            Skeleton(Modifier.fillMaxWidth().aspectRatio(1.6f))
            Skeleton(Modifier.fillMaxWidth().height(160.dp))
        }
    } else if (drawing != null) {
        key(figure.id) { LocalTutorDrawing.current(drawing, figure.id.toString()) }
    }
}

@Composable
internal fun TeachingCard(
    change: TeachingChange,
    figure: TutorFigure?,
    state: TutorConversationState,
    onDecide: () -> Unit,
    plan: @Composable () -> Unit,
) {
    val screen = TeachingChange.Reach.SCREEN in change.reach
    val busy = change.id in state.decidingChanges
    val title =
        when (change.forms.firstOrNull()) {
            TeachingChange.Forms.DIAGRAM, TeachingChange.Forms.EXPLORABLE -> R.string.tutor_diagrams
            TeachingChange.Forms.TABLE -> R.string.tutor_tables
            TeachingChange.Forms.CHART -> R.string.tutor_charts
            TeachingChange.Forms.TIMELINE -> R.string.tutor_timelines
            TeachingChange.Forms.WORKED_STEPS -> R.string.tutor_worked_steps
            TeachingChange.Forms.CODE -> R.string.richtext_code
            TeachingChange.Forms.SCENE -> R.string.tutor_pictures
            else -> null
        }
    OutlinedCard(Modifier.widthIn(max = TUTOR_CARD_MAX_WIDTH).fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Text(
                title?.let { stringResource(it) } ?: change.text,
                Modifier.semantics { heading() },
                style = MaterialTheme.typography.titleSmall,
            )
            plan()
            val includesPlan = TeachingChange.Reach.PLAN in change.reach
            if (change.status != TeachingChange.Status.APPLIED && change.canApply && (!screen || figure?.checkedDrawing() != null)) {
                val label =
                    when {
                        screen && includesPlan -> R.string.tutor_apply_here_lessons_plan
                        screen -> R.string.tutor_apply_here_lessons
                        includesPlan -> R.string.tutor_apply_lessons_plan
                        else -> R.string.tutor_apply_lessons
                    }
                OfferButton(
                    label = stringResource(label),
                    modifier = Modifier.fillMaxWidth(),
                    busy = busy,
                    enabled = !busy,
                    filled = true,
                    onClick = onDecide,
                )
            }
            when {
                change.id in state.refusedUndos -> {
                    UndoRefusedText()
                }

                change.status == TeachingChange.Status.APPLIED -> {
                    OutlinedButton(
                        onClick = onDecide,
                        busy = busy,
                        enabled = !busy,
                        leadingIcon = { ButtonIcon(R.drawable.ic_undo) },
                        size = ButtonSize.Small,
                    ) {
                        Text(stringResource(R.string.tutor_plan_change_undo))
                    }
                }

                change.status == TeachingChange.Status.UNDONE -> {
                    Text(
                        stringResource(R.string.tutor_teaching_undone),
                        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }
            if (change.id in state.failedDecisions) {
                Text(
                    stringResource(R.string.tutor_plan_change_failed),
                    Modifier.semantics { liveRegion = LiveRegionMode.Assertive },
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            if (screen && figure != null) FigureFrame(figure)
        }
    }
}
