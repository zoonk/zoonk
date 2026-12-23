package com.zoonk.android.feature.tutor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.model.LessonDrawing
import com.zoonk.android.feature.player.model.lessonDrawing
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Skeleton
import com.zoonk.api.models.TeachingChange
import com.zoonk.api.models.TutorFigure

val LocalTutorDrawing = staticCompositionLocalOf<@Composable (LessonDrawing, String) -> Unit> { { _, _ -> } }

@Composable
private fun TutorFigure.checkedDrawing() =
    remember(this) {
        if (status == TutorFigure.Status.READY) content?.let { lessonDrawing(it) } else null
    }

@Composable
internal fun FigureFrame(
    figure: TutorFigure,
    drawing: LessonDrawing? = figure.checkedDrawing(),
) {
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
            if (figure.form == TutorFigure.Form.TABLE || figure.form == TutorFigure.Form.WORKED_STEPS) {
                if (figure.form == TutorFigure.Form.TABLE) {
                    Skeleton(Modifier.fillMaxWidth().height(24.dp))
                    Skeleton(Modifier.fillMaxWidth(0.67f).height(24.dp))
                }
                Skeleton(Modifier.fillMaxWidth().height(20.dp))
                Skeleton(Modifier.fillMaxWidth(0.67f).height(20.dp))
            } else {
                Skeleton(Modifier.fillMaxWidth(0.5f).height(72.dp))
                Skeleton(Modifier.fillMaxWidth().aspectRatio(1.6f))
                Skeleton(Modifier.fillMaxWidth().height(160.dp))
            }
        }
    } else if (drawing != null) {
        key(figure.id) { LocalTutorDrawing.current(drawing, figure.id.toString()) }
    } else {
        // A drawing that's ready and didn't read is one only a newer build can draw.
        val isReady = figure.status == TutorFigure.Status.READY && figure.content != null
        Text(
            stringResource(if (isReady) R.string.cannot_show_yet else R.string.tutor_drawing_failed),
            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

@Composable
internal fun TeachingCard(
    change: TeachingChange,
    figure: TutorFigure?,
    state: TutorConversationState,
    onDecide: () -> Unit,
) {
    val drawing = figure?.checkedDrawing()
    val busy = change.id in state.decidingChanges
    val title =
        when (change.form) {
            TeachingChange.Form.DIAGRAM, TeachingChange.Form.EXPLORABLE -> R.string.tutor_diagrams
            TeachingChange.Form.TABLE -> R.string.tutor_tables
            TeachingChange.Form.CHART -> R.string.tutor_charts
            TeachingChange.Form.TIMELINE -> R.string.tutor_timelines
            TeachingChange.Form.WORKED_STEPS -> R.string.tutor_worked_steps
            TeachingChange.Form.CODE -> R.string.richtext_code
            else -> null
        }
    val label = title?.let { stringResource(it) }
    val failure = if (figure?.status == TutorFigure.Status.FAILED) stringResource(R.string.tutor_drawing_failed) else null
    Column(
        Modifier
            .widthIn(max = TUTOR_CARD_MAX_WIDTH)
            .fillMaxWidth()
            .semantics {
                if (label != null) contentDescription = label
                if (failure != null) stateDescription = failure
            },
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        if (figure != null && figure.status != TutorFigure.Status.FAILED) FigureFrame(figure, drawing)
        if (change.status == TeachingChange.Status.APPLIED) {
            OutlinedButton(
                onClick = onDecide,
                busy = busy,
                enabled = !busy,
                leadingIcon = { ButtonIcon(R.drawable.ic_undo) },
                size = ButtonSize.Small,
            ) {
                Text(stringResource(R.string.tutor_plan_change_undo))
            }
        } else if (figure?.status == TutorFigure.Status.DRAWING) {
            Skeleton(Modifier.fillMaxWidth().height(48.dp))
        } else if (change.canApply && (figure == null || figure.status == TutorFigure.Status.FAILED || drawing != null)) {
            OfferButton(
                label = stringResource(R.string.tutor_apply_here_lessons),
                modifier = Modifier.fillMaxWidth(),
                busy = busy,
                enabled = !busy,
                filled = true,
                onClick = onDecide,
            )
        }
        if (change.status == TeachingChange.Status.UNDONE) {
            Text(
                stringResource(R.string.tutor_teaching_undone),
                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        if (change.id in state.failedDecisions) {
            Text(
                stringResource(R.string.tutor_plan_change_failed),
                Modifier.semantics { liveRegion = LiveRegionMode.Assertive },
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}
