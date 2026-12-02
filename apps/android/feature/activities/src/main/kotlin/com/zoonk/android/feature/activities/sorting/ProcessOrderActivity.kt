package com.zoonk.android.feature.activities.sorting

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CollectionInfo
import androidx.compose.ui.semantics.CollectionItemInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.collectionInfo
import androidx.compose.ui.semantics.collectionItemInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.max
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityBadge
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityChecked
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.ActivityResultMark
import com.zoonk.android.feature.activities.ActivitySortableList
import com.zoonk.android.feature.activities.ExplainLine
import com.zoonk.android.feature.activities.ExplainLines
import com.zoonk.android.feature.activities.SortableItem
import com.zoonk.android.feature.activities.SortedRows
import com.zoonk.android.feature.activities.orderAnswer
import com.zoonk.android.feature.activities.orderIds
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.PlayableLibraryStepActivityContentProcessOrderFieldsStepsInner
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentProcessOrderValue as ProcessOrderContent
import com.zoonk.api.models.PlayableLibraryStepActivityContentProcessOrderFieldsStepsInner.Icon as ProcessIconName
private typealias ProcessStep = PlayableLibraryStepActivityContentProcessOrderFieldsStepsInner

val processOrderRenderer =
    ActivityRenderer(
        badge = { ActivityBadge(R.string.activities_sorting_badge_put_in_order, R.drawable.ic_swap_vert) },
        canvas = { ProcessOrderActivity(it) },
        explain =
            ActivityExplain(
                shows = { checked ->
                    !checked.isCorrect ||
                        (checked.content as ProcessOrderContent)
                            .value.fields.steps
                            .any { it.why != null }
                },
            ) { ProcessOrderExplain(it) },
    )

/**
 * Main's `ProcessOrderActivity`: the learner drags the steps into order. At a check the same rows slide into the right order,
 * each its size: a step the learner had there is marked right, and one that had to move shows its place as a correction, the
 * place the learner gave it struck through over its own. Why each step comes where it does is in Explain.
 */
@Composable
private fun ProcessOrderActivity(props: ActivityProps) {
    val content = (props.content as ProcessOrderContent).value
    val steps = content.fields.steps
    val shuffled = remember(content) { shuffleSteps(steps, "${content.prompt}:${steps.joinToString(",") { it.id }}") }
    var order by rememberSaveable { mutableStateOf(props.answer.orderIds ?: shuffled.map { it.id }) }
    val byId = steps.associateBy { it.id }

    if (props.isExploring) {
        ActivityCanvas(gap = 8.dp) {
            Column(
                Modifier.semantics { collectionInfo = CollectionInfo(rowCount = steps.size, columnCount = 1) },
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                steps.forEachIndexed { index, step -> ExploredStep(step, index) }
            }
        }
        return
    }

    val results = stepResults(steps.map { it.id }, order).associateBy { it.id }
    val sorted =
        SortedRows(
            ids = steps.map { it.id },
            moved = { id -> results[id]?.let { it.learnerPosition != it.position } == true },
            lead = { id -> results[id]?.let { CheckedLead(it) } },
        ).takeIf { props.isChecked }

    ActivityCanvas(gap = 8.dp) {
        ActivitySortableList(
            items = order.mapNotNull { id -> byId[id]?.let { SortableItem(id, it.text) } },
            label = stringResource(R.string.activities_sorting_steps_in_your_order),
            onReorder = { ids ->
                order = ids
                props.onAnswerChange(orderAnswer(ids))
            },
            enabled = !props.isLocked,
            sorted = sorted,
        ) { item, _ ->
            StepFace(byId[item.id]?.icon, item.label, sorted?.let { checkedLabel(results[item.id]) })
        }
        Text(
            stringResource(R.string.activities_sorting_drag_steps),
            Modifier.alpha(if (props.isChecked) 0f else 1f).then(if (props.isChecked) Modifier.clearAndSetSemantics {} else Modifier),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

/** What TalkBack hears before a checked step: where it goes, and where the learner had it. */
@Composable
private fun checkedLabel(result: StepResult?): String? {
    result ?: return null
    val had = result.learnerPosition
    return if (had == null || had == result.position) {
        stringResource(R.string.activities_sorting_step_where_you_had_it, result.position)
    } else {
        stringResource(R.string.activities_sorting_step_you_had_it_at, result.position, had)
    }
}

@Composable
private fun RowScope.StepFace(
    icon: ProcessIconName?,
    text: String,
    spoken: String?,
) {
    Row(
        Modifier.weight(1f).then(if (spoken == null) Modifier else Modifier.semantics { contentDescription = spoken }),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        icon?.let(::processIcon)?.let {
            Box(Modifier.height(32.dp), contentAlignment = Alignment.Center) {
                Icon(
                    painterResource(it),
                    contentDescription = null,
                    modifier = Modifier.size(18.dp),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        RichText(
            text,
            Modifier.weight(1f).padding(top = TEXT_TOP),
            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
        )
    }
}

/**
 * The mark in the handle's place: ✓ for a step the learner had there, or the place they gave it, small and struck through,
 * over the place it goes.
 */
@Composable
private fun CheckedLead(result: StepResult) {
    val had = result.learnerPosition
    if (had == result.position) {
        ActivityResultMark(AnswerResult.Right)
        return
    }
    val digits = MaterialTheme.typography.labelSmall.withTabularFigures()
    // The place the learner gave it sits over the right one and takes no room, so the row keeps its height.
    Layout(
        content = {
            Text(
                "${result.position}",
                color = MaterialTheme.colorScheme.tertiary,
                style =
                    MaterialTheme.typography.labelLarge
                        .withTabularFigures()
                        .copy(fontWeight = FontWeight.SemiBold),
            )
            had?.let {
                Text(
                    "$it",
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = digits.copy(lineHeight = digits.fontSize),
                    modifier = Modifier.struckThrough(MaterialTheme.zoonk.destructive),
                )
            }
        },
        modifier = Modifier.clearAndSetSemantics {},
    ) { measurables, constraints ->
        val loose = constraints.copy(minWidth = 0, minHeight = 0)
        val position = measurables[0].measure(loose)
        val gave = measurables.getOrNull(1)?.measure(loose)
        val width = maxOf(position.width, gave?.width ?: 0)
        layout(width, position.height) {
            position.place((width - position.width) / 2, 0)
            gave?.place((width - gave.width) / 2, -gave.height)
        }
    }
}

/** The type scale's hairline through a number, in [color], whatever the number's own color. */
private fun Modifier.struckThrough(color: Color): Modifier =
    drawWithContent {
        drawContent()
        val y = size.height / 2
        drawLine(color, Offset(0f, y), Offset(size.width, y), STRIKE.toPx())
    }

/** Where the right order is, in Explain: each step with why it comes there, and where the learner had put it. */
@Composable
private fun ProcessOrderExplain(checked: ActivityChecked) {
    val steps = (checked.content as ProcessOrderContent).value.fields.steps
    val results = stepResults(steps.map { it.id }, checked.answer.orderIds.orEmpty())
    ExplainLines(stringResource(R.string.activities_sorting_right_order)) {
        steps.forEachIndexed { index, step ->
            val had = results.getOrNull(index)?.learnerPosition
            ExplainLine(
                lead = {
                    Text(
                        "${index + 1}",
                        Modifier.width(16.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
                    )
                },
                note = step.why?.let { { RichText(it, style = LocalTextStyle.current) } },
            ) {
                Column {
                    RichText(step.text, style = LocalTextStyle.current)
                    if (had != null && had != index + 1) {
                        Text(
                            stringResource(R.string.activities_sorting_you_had_it_at, had),
                            color = MaterialTheme.zoonk.destructive,
                            style = MaterialTheme.typography.labelMedium,
                        )
                    }
                }
            }
        }
    }
}

/** An explanation's steps in order, each with its place, its icon and why. */
@Composable
private fun ExploredStep(
    step: ProcessStep,
    index: Int,
) {
    val shape = RoundedCornerShape(ZoonkRadius.option)

    Row(
        Modifier
            .fillMaxWidth()
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape)
            .semantics(mergeDescendants = true) { collectionItemInfo = CollectionItemInfo(index, 1, 0, 1) }
            .padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        StepMarks(step.icon, index + 1)
        Column(Modifier.weight(1f).padding(top = TEXT_TOP), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            RichText(step.text, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium))
            step.why?.let {
                RichText(it, style = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant))
            }
        }
    }
}

/** A step's place and its process icon, one line of the step's text tall. */
@Composable
private fun StepMarks(
    icon: ProcessIconName?,
    position: Int,
) {
    val colors = MaterialTheme.colorScheme
    val line =
        with(LocalDensity.current) {
            MaterialTheme.typography.bodyMedium.lineHeight
                .toDp()
        }
    Row(
        Modifier.height(max(MARKS, line + TEXT_TOP * 2)).clearAndSetSemantics {},
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            Modifier.defaultMinSize(BADGE, BADGE).background(colors.onSurface, CircleShape).padding(2.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                "$position",
                color = colors.surface,
                style =
                    MaterialTheme.typography.labelMedium
                        .withTabularFigures()
                        .copy(fontWeight = FontWeight.SemiBold),
            )
        }
        icon?.let(::processIcon)?.let {
            Icon(painterResource(it), contentDescription = null, modifier = Modifier.size(18.dp), tint = colors.onSurfaceVariant)
        }
    }
}

private val MARKS = 32.dp
private val STRIKE = 1.dp
private val BADGE = 28.dp

/** The step text sits this far below the top of its marks, so both share one first line. */
private val TEXT_TOP = 6.dp
