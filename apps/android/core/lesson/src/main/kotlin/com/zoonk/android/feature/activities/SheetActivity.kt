package com.zoonk.android.feature.activities

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatAmount
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import kotlin.math.abs
import kotlin.math.roundToLong
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentSheetValue as Sheet
import com.zoonk.api.models.PlayableLibraryStepActivityContentSheetFields as Fields
import com.zoonk.api.models.PlayableLibraryStepActivityContentSheetFieldsRowsInner as SheetRow

val sheetRenderer =
    ActivityRenderer(
        badge = { null },
        canvas = { SheetActivity(it) },
        practice =
            PracticeTool(
                read = { task, answer ->
                    val fields = (task.content as Sheet).value.fields
                    val inputs = answer.controls
                    PracticeReading(inputs != null && fields.complete(inputs), abs(fields.remaining(inputs.orEmpty()).toDouble()))
                },
                title = { stringResource(R.string.player_full) },
            ),
    )

private val Double.cents get() = (this * 100).roundToLong()

internal fun Fields.remaining(inputs: Map<String, Double>): Long = total.cents - rows.sumOf { (inputs[it.id] ?: it.initial).cents }

internal fun Fields.complete(inputs: Map<String, Double>): Boolean {
    val editable = rows.filter { it.edit != null }
    return inputs.size == editable.size &&
        editable.all { row ->
            val value = inputs[row.id] ?: return false
            val edit = row.edit ?: return false
            value in edit.min..edit.max && value.cents / 100.0 == value && edit.step.cents > 0 &&
                (value.cents - edit.min.cents) % edit.step.cents == 0L
        } && remaining(inputs) == 0L
}

@Composable
private fun SheetActivity(props: ActivityProps) {
    val fields = (props.content as Sheet).value.fields
    val locale = currentLocale()
    val format = { value: Double ->
        formatAmount(value, locale, fields.unit.takeUnless { it == "number" }, maximumFractionDigits = 2, minimumFractionDigits = 0)
    }
    val saved = props.answer.controls
    val inputs = fields.rows.filter { it.edit != null }.associate { it.id to (saved?.get(it.id) ?: it.initial) }
    val left = fields.remaining(inputs)
    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        if (props.isChecked) Allocation(fields, inputs, left, format)
        Column {
            if (props.preview) Amount(stringResource(R.string.player_total), format(fields.total))
            fields.rows.filterNot { props.preview && it.edit != null && it.initial == 0.0 }.forEachIndexed { index, row ->
                if (props.preview || index > 0) HorizontalDivider()
                val value = inputs[row.id] ?: row.initial
                Amount(
                    row.label,
                    format(value),
                    row.edit == null,
                    row.takeUnless { props.preview || props.isChecked },
                    value,
                    props.isLocked,
                ) {
                    props.onAnswerChange(controlAnswer(inputs + (row.id to it)))
                }
            }
            if (props.preview) {
                HorizontalDivider()
                Amount(stringResource(R.string.player_left), format(left / 100.0))
            }
            if (props.isChecked) {
                fields.derived.orEmpty().forEach { line ->
                    HorizontalDivider()
                    val amount = inputs[line.row] ?: fields.rows.first { it.id == line.row }.initial
                    Amount(line.label, format(amount.cents * line.periods / 100.0), muted = true)
                }
            }
        }
        if (!props.preview && !props.isChecked) Allocation(fields, inputs, left, format)
        if (!props.preview && (!props.isChecked || left != 0L)) {
            val status =
                when {
                    left < 0 -> stringResource(R.string.player_over, format(-left / 100.0))
                    left > 0 -> stringResource(R.string.player_remaining, format(left / 100.0))
                    else -> stringResource(R.string.player_full)
                }
            Text(status, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, style = MaterialTheme.typography.titleMedium)
        }
    }
}

@Composable
private fun Amount(
    label: String,
    formatted: String,
    muted: Boolean = false,
    row: SheetRow? = null,
    value: Double = 0.0,
    locked: Boolean = false,
    change: (Double) -> Unit = {},
) {
    val edit = row?.edit
    ActivityStepperRow(
        label,
        formatted,
        muted,
        showControls = edit != null,
        decrease =
            if (edit != null && !locked && value > edit.min) {
                { change((value.cents - edit.step.cents) / 100.0) }
            } else {
                null
            },
        increase =
            if (edit != null && !locked && value < edit.max) {
                { change((value.cents + edit.step.cents) / 100.0) }
            } else {
                null
            },
    )
}

@Composable
internal fun ActivityStepperRow(
    label: String,
    formatted: String,
    muted: Boolean = false,
    showControls: Boolean = true,
    decrease: (() -> Unit)?,
    increase: (() -> Unit)?,
) {
    val colors = MaterialTheme.colorScheme
    val color = if (muted) colors.onSurfaceVariant else colors.onSurface
    val style = MaterialTheme.typography.bodyLarge.withTabularFigures()
    FlowRow(
        Modifier.fillMaxWidth().heightIn(min = 56.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalArrangement = Arrangement.Center,
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, Modifier.weight(1f, fill = false).padding(end = 12.dp), color, style = style)
        if (!showControls) {
            Text(formatted, color = color, style = style)
        } else {
            ActivityStepper(label, formatted, decrease, increase)
        }
    }
}

@Composable
internal fun ActivityStepper(
    label: String,
    formatted: String,
    decrease: (() -> Unit)?,
    increase: (() -> Unit)?,
) {
    Row(
        Modifier.border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(ZoonkRadius.xl)),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(onClick = { decrease?.invoke() }, enabled = decrease != null) {
            Icon(painterResource(R.drawable.ic_remove), stringResource(R.string.player_decrease, label))
        }
        Text(
            formatted,
            Modifier.widthIn(min = 72.dp).weight(1f, fill = false).semantics {
                liveRegion = LiveRegionMode.Polite
            },
            textAlign = TextAlign.Center,
            style = MaterialTheme.typography.bodyLarge.withTabularFigures(),
        )
        IconButton(onClick = { increase?.invoke() }, enabled = increase != null) {
            Icon(painterResource(R.drawable.ic_add), stringResource(R.string.player_increase, label))
        }
    }
}

@Composable
private fun Allocation(
    fields: Fields,
    inputs: Map<String, Double>,
    left: Long,
    format: (Double) -> String,
) {
    val colors = MaterialTheme.colorScheme
    val label = stringResource(R.string.player_allocated, format((fields.total.cents - left) / 100.0), format(fields.total))
    val assigned = inputs.values.sumOf { it.cents }
    val shape = RoundedCornerShape(4.dp)
    Row(Modifier.fillMaxWidth().semantics { contentDescription = label }, horizontalArrangement = Arrangement.spacedBy(2.dp)) {
        fields.rows.forEach { row ->
            val amount = (inputs[row.id] ?: row.initial).cents.toFloat()
            val fixed = row.edit == null
            val share = if (!fixed && left < 0 && assigned > 0) amount * (assigned + left) / assigned else amount
            val fill = if (fixed) colors.onSurfaceVariant.copy(alpha = 0.2f) else colors.onSurface.copy(alpha = 0.65f)
            if (share > 0) Box(Modifier.weight(share).height(24.dp).background(fill, shape))
        }
        if (left != 0L) {
            val part = Modifier.weight(abs(left).toFloat()).height(24.dp)
            Box(
                if (left >
                    0
                ) {
                    part.dashedBorder(1.dp, colors.onSurfaceVariant, shape)
                } else {
                    part.background(MaterialTheme.zoonk.vizHighlight, shape)
                },
            )
        }
    }
}
