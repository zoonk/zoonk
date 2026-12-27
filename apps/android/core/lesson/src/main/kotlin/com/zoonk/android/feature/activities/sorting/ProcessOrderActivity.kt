package com.zoonk.android.feature.activities.sorting

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.LookaheadScope
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CollectionInfo
import androidx.compose.ui.semantics.CollectionItemInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.collectionInfo
import androidx.compose.ui.semantics.collectionItemInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.BarResult
import com.zoonk.android.feature.activities.LocalShowsHand
import com.zoonk.android.feature.activities.PracticeProgress
import com.zoonk.android.feature.activities.PracticeTool
import com.zoonk.android.feature.activities.ToolResult
import com.zoonk.android.feature.activities.orderAnswer
import com.zoonk.android.feature.activities.rememberMissSound
import com.zoonk.android.feature.activities.rememberWork
import com.zoonk.android.feature.activities.slideToPlace
import com.zoonk.android.feature.player.drawing.ToolHand
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.PlayableLibraryStepActivityContentProcessOrderFieldsStepsInner
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentProcessOrderValue as ProcessOrderContent
private typealias ProcessStep = PlayableLibraryStepActivityContentProcessOrderFieldsStepsInner

val processOrderRenderer =
    ActivityRenderer(
        practice = PracticeTool(saysMiss = true),
        canvas = { ProcessOrderActivity(it) },
    )

/**
 * Main's `ProcessOrderActivity`: the steps of something, out of order. The learner taps what comes next: a right one goes to its
 * place, and one that comes later says what it needs first.
 */
@Composable
private fun ProcessOrderActivity(props: ActivityProps) {
    val content = (props.content as ProcessOrderContent).value
    val steps = content.fields.steps
    val shuffled = remember(content) { shuffleSteps(steps, "${content.prompt}:${steps.joinToString(",") { it.id }}") }
    val isAnswering = props.phase == ActivityPhase.Answering
    var kept by rememberWork("placed", valid = { it in 0..steps.size }) { mutableIntStateOf(0) }
    var missedId by rememberSaveable { mutableStateOf<String?>(null) }
    val placed = if (isAnswering) kept else steps.size
    val waiting = steps.drop(placed)
    val missed = waiting.firstOrNull { it.id == missedId }
    val missSound = rememberMissSound()
    PracticeProgress(placed, missed != null)

    fun pick(step: ProcessStep) {
        if (props.isLocked) return
        if (step != waiting.firstOrNull()) {
            missedId = step.id
            missSound()
            return
        }
        missedId = null
        // With one left, there's nothing to choose.
        val isWhole = placed + 2 >= steps.size
        kept = if (isWhole) steps.size else placed + 1
        if (isWhole) props.onComplete(orderAnswer(steps.map { it.id }))
    }

    ActivityCanvas {
        LookaheadScope {
            Box {
                Column(
                    Modifier.semantics { collectionInfo = CollectionInfo(rowCount = steps.size, columnCount = 1) },
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    (steps.take(placed) + shuffled.filter { it in waiting }).forEachIndexed { index, step ->
                        key(step.id) {
                            ProcessRow(
                                step,
                                index,
                                number = (index + 1).takeIf { index < placed },
                                result =
                                    when {
                                        props.isExploring -> null
                                        index < placed -> AnswerResult.Right
                                        step == missed -> AnswerResult.Wrong
                                        else -> null
                                    },
                                showsWhy = props.isExploring,
                                enabled = !props.isLocked,
                                onPick = { pick(step) }.takeIf { index >= placed },
                                modifier = Modifier.slideToPlace(this@LookaheadScope),
                            )
                        }
                    }
                }
                if (isAnswering) {
                    ActivityAnnouncement(pluralStringResource(R.plurals.activities_sorting_steps_left, waiting.size, waiting.size))
                }
                if (LocalShowsHand.current && placed == 0) {
                    ToolHand(Modifier.align(HAND_PLACE).offset(y = HAND_TOP), HAND_WAY, isChoice = true)
                }
            }
        }
    }
    if (isAnswering && missed != null) {
        val line = missed.why ?: props.lastHint
        BarResult(ToolResult(stringResource(R.string.activities_sorting_something_first), line?.let(::AnnotatedString)))
    }
}

private val HAND_PLACE = BiasAlignment(horizontalBias = 0.33f, verticalBias = -1f)
private val HAND_TOP = 28.dp

/** Down the steps, so none stands out. */
private val HAND_WAY = DpOffset(0.dp, 60.dp) to DpOffset(0.dp, 116.dp)

/** A step in its place ([number]), or one to tap when it comes next ([onPick]). */
@Composable
private fun ProcessRow(
    step: ProcessStep,
    index: Int,
    number: Int?,
    result: AnswerResult?,
    showsWhy: Boolean,
    enabled: Boolean,
    onPick: (() -> Unit)?,
    modifier: Modifier,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val tone = answerTone(picked = false, result = result)
    Row(
        modifier
            .fillMaxWidth()
            .heightIn(min = 52.dp)
            .clip(shape)
            .background(colors.surface)
            .background(if (result == AnswerResult.Wrong) tone.container else Color.Transparent)
            .border(if (result == null) BorderStroke(1.dp, colors.outlineVariant) else tone.border, shape)
            .then(if (onPick == null) Modifier else Modifier.clickable(enabled = enabled, role = Role.Button, onClick = onPick))
            .semantics(mergeDescendants = true) { collectionItemInfo = CollectionItemInfo(index, 1, 0, 1) }
            .padding(12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        number?.let { StepPlace(it) }
        step.icon?.let(::processIcon)?.let {
            Icon(painterResource(it), contentDescription = null, modifier = Modifier.size(18.dp), tint = colors.onSurfaceVariant)
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            RichText(step.text, style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium))
            step.why?.takeIf { showsWhy }?.let {
                RichText(it, style = MaterialTheme.typography.bodyMedium.copy(color = colors.onSurfaceVariant))
            }
        }
    }
}

@Composable
private fun StepPlace(number: Int) {
    val colors = MaterialTheme.colorScheme
    Box(
        Modifier.defaultMinSize(28.dp, 28.dp).background(colors.onSurface, CircleShape).padding(2.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            "$number",
            color = colors.surface,
            style =
                MaterialTheme.typography.labelMedium
                    .withTabularFigures()
                    .copy(fontWeight = FontWeight.SemiBold),
        )
    }
}
