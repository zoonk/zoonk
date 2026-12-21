package com.zoonk.android.feature.activities

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.PlayableLibraryStepActivityContentFillTableFields.TableViewValue
import com.zoonk.api.models.TablePiece
import com.zoonk.api.models.TableSlot
import com.zoonk.api.models.TableView
import java.text.NumberFormat
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentFillTableValue as TableContent

private val TableContent.table get() = (value.fields as TableViewValue).value
val fillTableRenderer =
    ActivityRenderer(
        badge = { null },
        canvas = { FillTableActivity(it, (it.content as TableContent).table) },
        practice =
            PracticeTool(read = { task, answer ->
                val grid = (task.content as TableContent).table.grid
                PracticeReading(
                    grid.flatten().mapNotNull { it.id }.all { it in answer.assignmentPairs.orEmpty() },
                    Double.POSITIVE_INFINITY,
                )
            }),
    )
private val amountPattern = Regex("-?[0-9]{1,7}([.,][0-9]{0,2})?")

private fun minor(raw: String): String? {
    if (!raw.matches(amountPattern)) return null
    return raw
        .replace(',', '.')
        .toBigDecimalOrNull()
        ?.movePointRight(2)
        ?.toLong()
        ?.toString()
}

@Composable
private fun FillTableActivity(
    props: ActivityProps,
    table: TableView,
) {
    val pairs = props.answer.assignmentPairs.orEmpty()
    val slots = table.grid.flatten()
    var selected by rememberSaveable { mutableStateOf<String?>(null) }
    val active = selected ?: slots.firstOrNull { it.id != null && it.unit == null && it.id !in pairs }?.id
    val facts = table.facts
    val receipt = table.arrangement == TableView.Arrangement.RECEIPT
    val paired = table.arrangement == TableView.Arrangement.PAIRS
    val grouped = table.arrangement == TableView.Arrangement.BILLS
    val locked = props.isLocked || props.preview

    fun update(
        id: String,
        value: String?,
    ) {
        props.onAnswerChange(assignmentAnswer(if (value == null) pairs - id else pairs + (id to value)))
    }
    val pick: (String) -> Unit = { id ->
        if (active != null) {
            update(active, id)
            selected = null
        }
    }

    @Composable fun piece(
        p: TablePiece,
        modifier: Modifier,
    ) {
        val id = p.id
        val used = id != null && id in pairs.values
        val enabled = id != null && !used && !props.isChecked
        val shape = RoundedCornerShape(ZoonkRadius.xl)
        val box =
            if (enabled) {
                Modifier
                    .background(MaterialTheme.colorScheme.surface, shape)
                    .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape)
                    .clickable(enabled = !locked && active != null, role = Role.Button) { pick(id) }
            } else {
                Modifier
            }
        val ink = if (used) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface
        Row(
            modifier.then(box).heightIn(min = 48.dp).padding(4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
        ) {
            Text(
                p.text,
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.Medium,
                color = ink,
                textAlign = TextAlign.Center,
            )
        }
    }
    ActivityCanvas(gap = 16.dp) {
        if (table.title.isNotBlank() && !receipt) Text(table.title, fontWeight = FontWeight.SemiBold)
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (receipt) {
                Row(Modifier.padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(facts.first().label, Modifier.weight(1f))
                    piece(facts.first(), Modifier.weight(1f))
                }
                Column(
                    Modifier.background(MaterialTheme.colorScheme.surface, RoundedCornerShape(ZoonkRadius.xl)).padding(8.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    facts.drop(1).forEach { fact ->
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(
                                fact.label.ifEmpty {
                                    table.title
                                },
                                Modifier.weight(
                                    2f,
                                ),
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = if (fact.label.isEmpty()) FontWeight.SemiBold else FontWeight.Normal,
                            )
                            piece(fact, Modifier.weight(1f))
                        }
                    }
                }
            } else {
                facts.forEachIndexed { i, f ->
                    if ((!paired || i % 2 == 0) && (!grouped || f.id == null)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                f.label,
                                if (paired) Modifier.width(60.dp) else Modifier.weight(1f),
                                style = MaterialTheme.typography.bodyMedium,
                            )
                            piece(f, Modifier.weight(1f))
                            if (paired) piece(facts[i + 1], Modifier.weight(1f))
                        }
                    }
                }
            }
            if (grouped) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    facts.filter { it.id != null }.forEach { f ->
                        Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(f.label, style = MaterialTheme.typography.bodyMedium)
                            piece(f, Modifier)
                        }
                    }
                }
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (table.spreadsheet) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("", Modifier.width(16.dp))
                    table.grid.first().indices.forEach {
                        Text(
                            "ABC"[it].toString(),
                            Modifier.weight(1f),
                            textAlign = TextAlign.Center,
                            style = MaterialTheme.typography.labelMedium,
                        )
                    }
                }
            }
            table.grid.forEachIndexed { r, line ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (table.spreadsheet) Text((r + 1).toString(), Modifier.width(16.dp), style = MaterialTheme.typography.labelMedium)
                    line.forEachIndexed { i, c ->
                        val id = c.id
                        if (id == null) {
                            Text(
                                c.text,
                                Modifier.weight(1f).padding(vertical = 4.dp),
                                textAlign = TextAlign.Center,
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.SemiBold,
                            )
                        } else {
                            val label =
                                table.grid
                                    .take(r)
                                    .lastOrNull { it[i].text.isNotEmpty() }
                                    ?.get(i)
                                    ?.text
                                    .orEmpty()
                            val value = pairs[id]
                            val shown =
                                if (c.unit != null) {
                                    value
                                        ?.toLongOrNull()
                                        ?.let {
                                            val formatter = NumberFormat.getNumberInstance(currentLocale())
                                            formatter.isGroupingUsed = false
                                            formatter.format(it.toBigDecimal().movePointLeft(2))
                                        }.orEmpty()
                                } else {
                                    (facts + table.extras).firstOrNull { it.id == value && value != null }?.text.orEmpty()
                                }
                            val right = props.expected.assignmentPairs?.let { it[id] == value }
                            Entry(c, shown, "${"ABC"[i]}${r + 1} $label", !locked && active == id, locked, right, Modifier.weight(1f)) {
                                selected = if (c.unit == null) id else null
                                update(id, it)
                            }
                        }
                    }
                }
            }
        }
        if (table.extras.isNotEmpty()) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                table.extras.forEach { piece(it, Modifier.weight(1f)) }
            }
        }
    }
}

@Composable
private fun Entry(
    slot: TableSlot,
    shown: String,
    label: String,
    active: Boolean,
    locked: Boolean,
    right: Boolean?,
    modifier: Modifier,
    change: (String?) -> Unit,
) {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val result = right?.let { if (it) AnswerResult.Right else AnswerResult.Wrong }
    val tone = answerTone(false, result)
    val empty = shown.isEmpty() && !active && slot.unit == null
    val outline =
        when {
            active -> Modifier.border(2.dp, MaterialTheme.zoonk.vizAccent, shape)
            empty -> Modifier.dashedBorder(1.dp, MaterialTheme.colorScheme.outline, shape)
            else -> Modifier.border(tone.border, shape)
        }
    val verdict =
        right?.let {
            stringResource(if (it) R.string.player_correction_right else R.string.player_language_incorrect)
        }
    val fill = if (empty) Modifier else Modifier.background(tone.container, shape)
    val box = modifier.then(fill).then(outline).heightIn(min = 48.dp)
    val unit = slot.unit
    if (unit != null) {
        val input = rememberWorkText("amount", shown)
        val raw = input.text.toString()
        LaunchedEffect(raw) { if (!locked && minor(raw) != minor(shown)) change(minor(raw)) }
        Row(
            box.padding(horizontal = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Text(unit)
            BasicTextField(
                input,
                Modifier.weight(1f).semantics {
                    contentDescription = label
                    if (verdict != null) stateDescription = verdict
                },
                enabled = !locked,
                lineLimits = TextFieldLineLimits.SingleLine,
                keyboardOptions =
                    KeyboardOptions(
                        keyboardType = KeyboardType.Decimal,
                    ),
                textStyle = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurface),
            )
            if (result != null) {
                ActivityResultMark(result)
            } else if (raw.isEmpty()) {
                Icon(painterResource(R.drawable.ic_keyboard), null, Modifier.size(16.dp), MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    } else {
        val button =
            box
                .clickable(enabled = !locked, role = Role.Button) { change(null) }
                .semantics {
                    contentDescription = label
                    selected = active
                    if (verdict != null) stateDescription = verdict
                }.padding(horizontal = 3.dp)
        Row(button, horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
            Text(
                if (active &&
                    shown.isEmpty()
                ) {
                    "+"
                } else {
                    shown
                },
                Modifier.weight(1f, fill = false),
                textAlign = TextAlign.Center,
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.Medium,
            )
            if (result != null) {
                ActivityResultMark(result)
            } else if (shown.isNotEmpty()) {
                Spacer(Modifier.width(16.dp))
            }
        }
    }
}
