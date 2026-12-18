package com.zoonk.android.feature.activities.reasoning

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityCanvasLabel
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.ActivitySelectGrid
import com.zoonk.android.feature.activities.ActivityTile
import com.zoonk.android.feature.activities.ExplainLine
import com.zoonk.android.feature.activities.ExplainLines
import com.zoonk.android.feature.activities.assignmentAnswer
import com.zoonk.android.feature.activities.assignmentPairs
import com.zoonk.android.feature.activities.selectionAnswer
import com.zoonk.android.feature.activities.selectionIds
import com.zoonk.android.ui.components.AnswerOption
import com.zoonk.android.ui.components.AnswerOptionGroup
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.LocalOptionKeys
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.SelectionChips
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.richtext.richLine
import com.zoonk.api.models.PlayableLibraryStepActivityContentSlotsFields
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentRuleBoardValue as Board
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentSlotsValue as Slots

val slotsRenderer =
    ActivityRenderer(
        badge = { null },
        canvas = { SlotsActivity(it) },
        explain =
            ActivityExplain { checked ->
                val fields = (checked.content as Slots).value.fields
                ExplainLines {
                    fields.slots.forEach { slot ->
                        slot.cards.find { it.id in checked.answer.selectionIds.orEmpty() }?.let { card ->
                            ExplainLine(note = { RichText(card.why) }) { RichText(card.text) }
                        }
                    }
                }
            },
    )

internal fun PlayableLibraryStepActivityContentSlotsFields.closest(ids: List<String>): List<String> {
    val combinations =
        slots.fold(listOf(emptyList<String>())) { candidates, slot ->
            candidates.flatMap { prefix -> slot.cards.filter { it.accepted }.map { prefix + it.id } }
        }
    val cards = slots.flatMap { it.cards }.associateBy { it.id }
    return combinations
        .filter { candidate ->
            candidate.none { id ->
                cards
                    .getValue(id)
                    .excludes
                    .orEmpty()
                    .any { it in candidate }
            }
        }.maxByOrNull { candidate -> candidate.count { it in ids } }
        .orEmpty()
}

@Composable
private fun SlotsActivity(props: ActivityProps) {
    val fields = (props.content as Slots).value.fields
    var partial by rememberSaveable {
        mutableStateOf(
            fields.slots.map { slot ->
                slot.initial
                    ?: slot.cards
                        .firstOrNull { props.isExploring && it.id in props.expected.selectionIds.orEmpty() }
                        ?.id
                        .orEmpty()
            },
        )
    }
    val ids = props.answer.selectionIds ?: partial
    val corrected = remember(fields, ids, props.isChecked) { if (props.isChecked) fields.closest(ids) else emptyList() }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SlotSentence(fields.lead, fields.slots.map { slot -> slot.cards.firstOrNull { it.id in ids }?.text })
        fields.slots.forEachIndexed { index, slot ->
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                ActivityCanvasLabel(slot.label)
                CompositionLocalProvider(LocalOptionKeys provides false) {
                    AnswerOptionGroup {
                        slot.cards.forEachIndexed { cardIndex, card ->
                            val picked = card.id in ids
                            val mark =
                                when {
                                    card.id in corrected -> AnswerResult.Right
                                    props.isChecked && picked -> AnswerResult.Wrong
                                    else -> null
                                }
                            AnswerOption(
                                marker = cardIndex + 1,
                                picked = picked,
                                result = mark,
                                enabled = !props.isLocked,
                                onClick = {
                                    val next =
                                        fields.slots.mapIndexed { i, row ->
                                            if (i == index) {
                                                card.id
                                            } else {
                                                row.cards
                                                    .find { it.id in ids }
                                                    ?.id
                                                    .orEmpty()
                                            }
                                        }
                                    partial = next
                                    props.onAnswerChange(if (next.all { it.isNotEmpty() }) selectionAnswer(next) else null)
                                },
                            ) {
                                Column {
                                    RichText(card.text, style = LocalTextStyle.current)
                                    card.citation?.let {
                                        Text(
                                            it,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            style = MaterialTheme.typography.labelSmall,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

private val BLANK = Regex("_{3,}")

@Composable
private fun SlotSentence(
    lead: String,
    parts: List<String?>,
) {
    val split = remember(lead) { BLANK.split(lead).takeIf { it.size == parts.size + 1 } }
    val words = (split ?: listOf(lead)).map { richLine(it).text }
    val picks = parts.map { part -> part?.let { richLine(it.replace(' ', '\u00A0')).text } }
    val space = if (currentLocale().language in NO_SENTENCE_SPACE) "" else " "
    val text =
        remember(words, picks, space) {
            buildAnnotatedString {
                append(words.first())
                picks.forEachIndexed { index, part ->
                    if (split == null) append(if (index == 0) space else "\u2002")
                    val start = length
                    withStyle(SpanStyle(fontWeight = FontWeight.Medium)) {
                        if (part == null) append(EMPTY_SLOT) else append(part)
                    }
                    addStringAnnotation(SLOT, "", start, length)
                    if (split != null) append(words[index + 1])
                }
            }
        }
    val color = MaterialTheme.colorScheme.outlineVariant
    ReadingText(
        text,
        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        style = LocalTextStyle.current.copy(lineHeight = 2.em),
        drawMarks = { layout ->
            val stroke = 1.dp.toPx()
            val dashes = PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 3.dp.toPx()))
            text.getStringAnnotations(SLOT, 0, text.length).forEach { slot ->
                for (line in layout.getLineForOffset(slot.start)..layout.getLineForOffset(slot.end - 1)) {
                    val from = maxOf(slot.start, layout.getLineStart(line))
                    val to = minOf(slot.end, layout.getLineEnd(line))
                    if (to <= from) continue
                    val first = layout.getBoundingBox(from)
                    val last = layout.getBoundingBox(to - 1)
                    val y = layout.getLineBottom(line) - stroke / 2
                    drawLine(
                        color,
                        Offset(minOf(first.left, last.left), y),
                        Offset(maxOf(first.right, last.right), y),
                        stroke,
                        pathEffect = dashes,
                    )
                }
            }
        },
    )
}

private const val SLOT = "zoonk.slot"

/** Main's `min-w-16` blank: figure spaces as wide as 64dp at body size. */
private val EMPTY_SLOT = "\u2007".repeat(9)

/** Main's `getSentenceSpace`: Chinese and Japanese put no space between a sentence's parts. */
private val NO_SENTENCE_SPACE = setOf("zh", "ja")

val ruleBoardRenderer = ActivityRenderer(badge = { null }, canvas = { RuleBoard(it) })

@Composable
private fun RuleBoard(props: ActivityProps) {
    val fields = (props.content as Board).value.fields
    val replay = props.answer.assignmentPairs
    var values by rememberSaveable {
        mutableStateOf(fields.facts.associate { it.id to (replay?.get(it.id)?.toLongOrNull() ?: it.initial) })
    }
    val match = fields.rules.firstOrNull { rule -> rule.`when`.all { values[it.fact] in it.oneOf } }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        fields.facts.forEach { fact ->
            ActivityCanvasLabel(fact.label)
            SelectionChips {
                fact.options.forEachIndexed { index, label ->
                    SelectionChip(
                        label,
                        values[fact.id] == index.toLong(),
                        {
                            values = values + (fact.id to index.toLong())
                            if (props.isExploring) props.onAnswerChange(assignmentAnswer(values.mapValues { it.value.toString() }))
                        },
                        enabled = !props.isLocked,
                    )
                }
            }
        }
        Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            (match?.let { listOf(it) } ?: fields.rules).forEach { rule ->
                val label = if (match == null) R.string.activities_reasoning_not_applicable else R.string.activities_reasoning_applies
                Text(stringResource(label, rule.name), fontWeight = FontWeight.SemiBold)
                SourcedQuote(rule.basis, rule.source, rule.limit)
            }
        }
    }
}

@Composable
internal fun SourcedQuote(
    text: String,
    source: String?,
    limit: String?,
) {
    val rule = MaterialTheme.colorScheme.outlineVariant
    RichText(
        text,
        Modifier
            .drawBehind {
                val x = if (layoutDirection == LayoutDirection.Ltr) 1.dp.toPx() else size.width - 1.dp.toPx()
                drawLine(rule, Offset(x, 0f), Offset(x, size.height), 2.dp.toPx())
            }.padding(start = 14.dp),
    )
    val line = factsLine(source, limit)
    if (line.isNotBlank()) ActivityCanvasLabel(line)
}
