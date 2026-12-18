package com.zoonk.android.feature.essay

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.result.ResultStep
import com.zoonk.android.feature.writing.MinimumLegend
import com.zoonk.android.feature.writing.PointsReadout
import com.zoonk.android.feature.writing.RangeMeter
import com.zoonk.android.feature.writing.deductionRange
import com.zoonk.android.feature.writing.formatPoints
import com.zoonk.android.feature.writing.minimumLine
import com.zoonk.android.feature.writing.minimumShare
import com.zoonk.android.feature.writing.pointsRange
import com.zoonk.android.ui.components.AnswerDiffKind
import com.zoonk.android.ui.components.AnswerDiffPart
import com.zoonk.android.ui.components.AnswerDiffText
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DisclosureRow
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.MeterPart
import com.zoonk.android.ui.components.MeterParts
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TagBesideOrUnder
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.diffCorrection
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.components.stepHeading
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.ResultPages
import com.zoonk.android.ui.scaffold.spreadShows
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.WritingItemOutput
import com.zoonk.api.models.WritingPromptOutput
import com.zoonk.api.models.WritingRangeOutput
import com.zoonk.api.models.WritingResultOutputLevelsCriteriaInner
import com.zoonk.api.models.WritingResultOutputLevelsCriteriaInner.Level
import com.zoonk.api.models.WritingZeroKind

internal class WritingWalk(
    val grade: WritingGrade,
    val prompt: WritingPromptOutput,
    val text: String,
    val context: String?,
    val question: String?,
    val onAnswers: (() -> Unit)?,
    val reopened: Boolean = false,
    val rewritable: Boolean = false,
    val firstDraft: WritingGrade? = null,
) {
    @Composable
    fun steps(): List<ResultStep> {
        val state = rememberSaveableStateHolder()
        return grade.screens.map { screen ->
            ResultStep(screen.name) { state.SaveableStateProvider(screen.name) { Screen(screen) } }
        }
    }

    @Composable
    private fun Screen(screen: WritingScreen) {
        val lines = prompt.lines?.toInt()
        val step = grade.nextStep
        Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
            when (screen) {
                WritingScreen.Score -> {
                    val opening = grade.opening
                    val criterion = grade.criteria.firstOrNull { it.id == opening?.criterionId }
                    if (grade.points != null || grade.zeroReason != null) {
                        Readout()
                    } else if (criterion != null) {
                        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Text(
                                criterion.name,
                                Modifier.stepHeading().semantics { heading() },
                                style = MaterialTheme.typography.titleLarge,
                            )
                            Standing(criterion.level, null)
                        }
                    }
                    if (opening != null && criterion != null) {
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            if (opening.earned) DoneMark()
                            Text(criterion.comment, style = MaterialTheme.typography.bodyLarge)
                        }
                    }
                }

                WritingScreen.Fix -> {
                    val focus = grade.focus
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        if (step?.title != null && focus != null && grade.criteria.size > 1) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(
                                    focus.name,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    style = MaterialTheme.typography.bodyMedium,
                                )
                                Standing(focus.level, grade.score(focus.id))
                            }
                        }
                        StepTitle(step?.title ?: focus?.name.orEmpty(), Modifier.stepHeading())
                    }
                    FixBody(step?.quote, step?.text, step?.example)
                }

                WritingScreen.Limit -> {
                    StepTitle(
                        if (lines ==
                            null
                        ) {
                            stringResource(R.string.essay_limit_title_any)
                        } else {
                            pluralStringResource(R.plurals.essay_limit_title, lines, lines)
                        },
                        Modifier.stepHeading(),
                    )
                    Text(
                        if (lines ==
                            null
                        ) {
                            stringResource(R.string.essay_limit_text_any)
                        } else {
                            stringResource(R.string.essay_limit_text, lines)
                        },
                        style = MaterialTheme.typography.bodyLarge,
                    )
                }

                WritingScreen.Short -> {
                    StepTitle(stringResource(R.string.essay_short_title), Modifier.stepHeading())
                    Text(stringResource(R.string.essay_short_text), style = MaterialTheme.typography.bodyLarge)
                    Rows()
                }

                WritingScreen.Zero -> {
                    StepTitle(zeroTitle(grade.zeroKind) ?: stringResource(R.string.essay_zero_title), Modifier.stepHeading())
                    FixBody(null, step?.text, step?.example)
                    Rows()
                }

                WritingScreen.Corrections -> {
                    TagBesideOrUnder(
                        modifier = Modifier.fillMaxWidth(),
                        content = { StepTitle(stringResource(R.string.essay_corrections), Modifier.stepHeading()) },
                        tag = {
                            Text(
                                correctionCount(grade),
                                style = MaterialTheme.typography.bodyLarge,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        },
                    )
                    WritingCorrections(grade, preview = true)
                }

                WritingScreen.Everything -> {
                    Readout()
                    Rows(criteria = true)
                }
            }
        }
    }

    @Composable
    private fun Readout() {
        val points = grade.points
        if (points != null) {
            PointsHeader(points, grade, prompt, firstDraft)
        } else if (grade.zeroReason != null) {
            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                ScoreHeading(firstDraft) { PointsReadout(0.0, 0.0, max = null, decimals = 0) }
                ZeroRule(grade.zeroReason, grade.zeroQuote)
            }
        }
    }

    @Composable
    private fun Rows(criteria: Boolean = false) {
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            if (criteria && grade.points == null && grade.zeroReason == null) {
                val title = stringResource(R.string.essay_all_feedback)
                Box(
                    Modifier.size(1.dp).stepHeading().semantics {
                        heading()
                        contentDescription = title
                    },
                )
            } else {
                RowDivider()
            }
            if (criteria) WritingCriteria(grade, reopened)
            ClosingRows(grade, prompt, context, question, text, onAnswers, rewritable)
        }
    }
}

@Composable
private fun RowDivider() = HorizontalDivider(Modifier.padding(horizontal = LIST_ITEM_INSET))

@Composable
private fun ScoreHeading(
    firstDraft: WritingGrade?,
    readout: @Composable () -> Unit,
) {
    val first = firstDraft?.points
    if (first != null || firstDraft?.zeroReason != null) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(32.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
            Column(
                Modifier.semantics(mergeDescendants = true) {},
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Eyebrow(stringResource(R.string.essay_first_draft))
                PointsReadout(first?.total?.low ?: 0.0, first?.total?.high ?: 0.0, first?.max, decimals = first?.decimals ?: 0)
            }
            Column(
                Modifier.semantics(mergeDescendants = true) { heading() }.stepHeading(),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Eyebrow(stringResource(R.string.essay_after_feedback))
                readout()
            }
        }
        return
    }

    Column(
        Modifier.semantics(mergeDescendants = true) { heading() }.stepHeading(),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        readout()
        Text(
            stringResource(R.string.essay_estimated_score),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

@Composable
private fun ZeroRule(
    reason: String,
    quote: String?,
) {
    Text(reason, style = MaterialTheme.typography.bodyLarge)
    quote?.let { QuotedLine(it) }
}

/** The total on the question's scale, with the minimum where the two scales match. */
@Composable
private fun PointsHeader(
    points: WritingPoints,
    grade: WritingGrade,
    prompt: WritingPromptOutput,
    firstDraft: WritingGrade?,
) {
    val part = prompt.partMinimum
    val partMax = part?.max
    val percent = part?.minimum?.unit?.value == "percent"
    val share = part?.let { minimumShare(percent, it.minimum.value, it.max) }

    val sameScale = partMax == points.max
    val decimals = points.decimals

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        ScoreHeading(firstDraft) { PointsReadout(points.total.low, points.total.high, points.max, decimals = decimals) }
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            RangeMeter(points.total.low, points.total.high, points.max, minimumShare = share.takeIf { sameScale })
            if (part != null) {
                val label = factsLine(prompt.part, minimumLine(part.minimum.value, percent, partMax))
                if (sameScale) {
                    MinimumLegend(label)
                } else {
                    Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        val zero = grade.zeroReason
        if (zero != null) {
            ZeroRule(zero, grade.zeroQuote)
        }
    }
}

private val EXAMPLE_SEPARATOR = Regex("\\s*[,:，、：]\\s*")

@Composable
private fun FixBody(
    quote: String?,
    text: String?,
    example: String?,
    small: Boolean = false,
) {
    if (quote.isNullOrBlank() && text.isNullOrBlank() && example.isNullOrBlank()) return
    val style = if (small) MaterialTheme.typography.bodyMedium else MaterialTheme.typography.bodyLarge
    Column(verticalArrangement = Arrangement.spacedBy(if (small) 12.dp else 20.dp)) {
        if (!quote.isNullOrBlank()) QuotedLine(quote, highlight = true, small = small)
        if (!text.isNullOrBlank()) Text(text, style = style)
        if (!example.isNullOrBlank()) {
            val label = stringResource(R.string.essay_example_label)
            val trimmed = example.trim()
            val parts = trimmed.split(EXAMPLE_SEPARATOR, limit = 2)
            val body = parts.getOrNull(1)?.takeIf { it.isNotBlank() && parts.first().equals(label, ignoreCase = true) } ?: trimmed
            Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                VerticalDivider(Modifier.fillMaxHeight(), thickness = 2.dp, color = MaterialTheme.colorScheme.tertiary)
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                    Text(body, style = style)
                }
            }
        }
    }
}

@Composable
private fun zeroTitle(kind: WritingZeroKind?): String? =
    when (kind) {
        WritingZeroKind.UNKNOWN_DEFAULT_OPEN_API -> {
            null
        }

        WritingZeroKind.BLANK -> {
            stringResource(R.string.essay_zero_blank_title)
        }

        WritingZeroKind.OFF_TOPIC -> {
            stringResource(R.string.essay_zero_title)
        }

        WritingZeroKind.WRONG_FORM -> {
            stringResource(R.string.essay_zero_wrong_form_title)
        }

        WritingZeroKind.TOO_FEW_LINES -> {
            stringResource(R.string.essay_zero_too_few_lines_title)
        }

        WritingZeroKind.COPIED_SUPPORT -> {
            stringResource(R.string.essay_zero_copied_support_title)
        }

        WritingZeroKind.IDENTIFICATION -> {
            stringResource(R.string.essay_zero_identification_title)
        }

        null -> {
            null
        }
    }

@Composable
private fun QuotedLine(
    text: String,
    highlight: Boolean = false,
    small: Boolean = false,
) {
    Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        val rule = if (highlight) MaterialTheme.zoonk.warning else MaterialTheme.colorScheme.outlineVariant
        VerticalDivider(Modifier.fillMaxHeight(), thickness = 2.dp, color = rule)
        Text(
            text,
            fontStyle = FontStyle.Italic,
            style = if (small) MaterialTheme.typography.bodyMedium else MaterialTheme.typography.bodyLarge,
            color = if (highlight) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun levelName(level: Level): String {
    return stringResource(
        when (level) {
            Level.UNKNOWN_DEFAULT_OPEN_API -> return ""
            Level.COMPLETE -> R.string.essay_level_complete
            Level.STRONG -> R.string.essay_level_strong
            Level.PARTIAL -> R.string.essay_level_partial
            Level.MISSING -> R.string.essay_level_missing
        },
    )
}

private val Level.cells: Int
    get() =
        when (this) {
            Level.UNKNOWN_DEFAULT_OPEN_API -> 0
            Level.COMPLETE -> 4
            Level.STRONG -> 3
            Level.PARTIAL -> 2
            Level.MISSING -> 0
        }

private data class Score(
    val range: WritingRangeOutput,
    val max: Double,
    val decimals: Int,
)

private fun WritingGrade.score(id: String): Score? {
    val scale = points ?: return null
    val row = scale.rows.firstOrNull { it.id == id } ?: return null
    return Score(row.range ?: WritingRangeOutput(row.earned, row.earned), row.max, row.decimals?.toInt() ?: scale.decimals)
}

private fun String?.distinctFrom(other: String?) = this?.takeUnless { it.trim() == other?.trim() }

@Composable
private fun WritingCriteria(
    grade: WritingGrade,
    reopened: Boolean,
) {
    grade.criteria.forEach { criterion ->
        val focus = grade.nextStep?.takeIf { grade.focus == criterion }
        val onlyItems = grade.onlyItems
        val title = focus?.title?.takeIf { onlyItems }
        var expanded by rememberSaveable(criterion.id) { mutableStateOf(reopened && (onlyItems || focus != null)) }
        DisclosureRow(
            title = title ?: criterion.name,
            expanded = expanded,
            onExpandedChange = { expanded = it },
            leading = null,
            supporting = if (onlyItems) null else ({ Standing(criterion.level, grade.score(criterion.id)) }),
            meta =
                if (criterion.id in grade.progress?.fixed.orEmpty()) {
                    (
                        {
                            Icon(
                                painterResource(R.drawable.ic_arrow_upward),
                                stringResource(R.string.essay_better),
                                Modifier.size(16.dp),
                                tint = MaterialTheme.colorScheme.tertiary,
                            )
                        }
                    )
                } else {
                    null
                },
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (title != null) FixBody(focus.quote, focus.text, focus.example, small = true)
                val worked = criterion.level != Level.COMPLETE
                FixBody(
                    criterion.quote.distinctFrom(focus?.quote).takeIf { worked },
                    criterion.comment.distinctFrom(focus?.text),
                    criterion.example.distinctFrom(focus?.example).takeIf { worked },
                    small = true,
                )
                criterion.limit?.let {
                    Text(
                        it,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
                if (focus != null && title == null) {
                    focus.title?.let { Text(it, style = MaterialTheme.typography.titleSmall) }
                    FixBody(focus.quote, focus.text, focus.example, small = true)
                }
                if (!onlyItems) criterion.items.orEmpty().forEach { CriterionItem(it, false) }
            }
        }
        RowDivider()
        if (onlyItems) {
            criterion.items.orEmpty().forEach {
                CriterionItem(it, true)
                RowDivider()
            }
        }
    }
}

@Composable
private fun CriterionItem(
    item: WritingItemOutput,
    separate: Boolean,
) {
    val score = item.points?.takeIf { it.max > 0 }?.let { Score(WritingRangeOutput(it.earned, it.earned), it.max, it.decimals.toInt()) }
    val level = Level.valueOf(item.level.name)
    val complete = level == Level.COMPLETE
    if (item.met == null) {
        val mark: @Composable () -> Unit = { StatusMark(if (complete) MarkStatus.Done else MarkStatus.Open) }
        if (separate) {
            ListRow(
                headline = { Text(item.description) },
                headlineStyle = MaterialTheme.typography.bodyMedium,
                stateDescription = levelName(level),
                leading = mark,
                meta = score?.let { { Text(it.label(), style = MaterialTheme.zoonkType.data) } },
            )
        } else {
            MarkedLine(item.description, levelName(level), muted = !complete, score = score, mark = mark)
        }
    } else if (separate) {
        var expanded by rememberSaveable { mutableStateOf(false) }
        DisclosureRow(
            title = item.description,
            expanded = expanded,
            onExpandedChange = { expanded = it },
            leading = null,
            supporting = { Standing(level, score) },
        ) { ItemSteps(item) }
    } else {
        HorizontalDivider()
        Text(item.description, style = MaterialTheme.typography.titleSmall)
        Standing(level, score)
        ItemSteps(item)
    }
}

@Composable
private fun ItemSteps(item: WritingItemOutput) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item.met?.let {
            MarkedLine(it, stringResource(R.string.essay_your_answer), muted = false) {
                if (item.next ==
                    null
                ) {
                    DoneMark()
                } else {
                    Box(Modifier.size(12.dp).border(2.dp, MaterialTheme.colorScheme.tertiary, CircleShape))
                }
            }
        }
        item.next?.let {
            MarkedLine(it, stringResource(R.string.essay_for_full_marks), muted = true) {
                Icon(
                    painterResource(R.drawable.ic_arrow_upward),
                    null,
                    Modifier.size(16.dp),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun MarkedLine(
    text: String,
    label: String,
    muted: Boolean,
    score: Score? = null,
    mark: @Composable () -> Unit,
) {
    Row(Modifier.semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(
            Modifier
                .size(
                    with(LocalDensity.current) {
                        MaterialTheme.typography.bodyMedium.lineHeight
                            .toDp()
                    },
                ).clearAndSetSemantics { contentDescription = label },
            contentAlignment = Alignment.Center,
        ) { mark() }
        Text(
            text,
            Modifier.weight(1f),
            style = MaterialTheme.typography.bodyMedium,
            color = if (muted) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
        )
        if (score != null) Text(score.label(), style = MaterialTheme.zoonkType.data)
    }
}

@Composable
private fun Score.label() =
    stringResource(R.string.essay_score_of, pointsRange(range.low, range.high, decimals), formatPoints(max, currentLocale()))

@Composable
private fun Standing(
    level: Level,
    score: Score?,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        if (score != null) {
            val ink = MaterialTheme.colorScheme.onSurface
            val low = if (score.max > 0) (score.range.low / score.max).toFloat().coerceIn(0f, 1f) else 0f
            val high = if (score.max > 0) (score.range.high / score.max).toFloat().coerceIn(low, 1f) else 0f
            MeterParts(
                listOfNotNull(
                    MeterPart(MeterPart.Fill.Solid(ink), low).takeIf { low > 0f },
                    MeterPart(MeterPart.Fill.Solid(ink.copy(alpha = 0.3f)), high - low).takeIf { high > low },
                    MeterPart(MeterPart.Fill.Track, 1f - high).takeIf { high < 1f },
                ),
                Modifier.width(64.dp),
            )
            Text(
                score.label(),
                style = MaterialTheme.zoonkType.data,
            )
        } else {
            Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                repeat(4) { index ->
                    val color =
                        if (index <
                            level.cells
                        ) {
                            MaterialTheme.colorScheme.tertiary
                        } else {
                            MaterialTheme.colorScheme.surfaceContainerHighest
                        }
                    Box(Modifier.size(8.dp).clip(RoundedCornerShape(2.dp)).background(color))
                }
            }
            Text(
                levelName(level),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

@Composable
private fun correctionCount(grade: WritingGrade): String {
    val deduction = grade.points?.deduction
    return if (deduction != null &&
        deduction.high > 0
    ) {
        deductionRange(deduction.low, deduction.high)
    } else {
        formatNumber(grade.errors.size.toDouble(), currentLocale())
    }
}

private const val FIRST_CORRECTIONS = 5

@Composable
private fun WritingCorrections(
    grade: WritingGrade,
    preview: Boolean = false,
) {
    var all by rememberSaveable { mutableStateOf(!preview) }
    val errors = if (all) grade.errors else grade.errors.take(FIRST_CORRECTIONS)
    Column {
        errors.forEachIndexed { index, error ->
            if (index > 0) HorizontalDivider()
            val description = stringResource(R.string.essay_correction, error.quote, error.correction)
            val row = Modifier.fillMaxWidth().padding(vertical = 12.dp).semantics(mergeDescendants = true) {}
            val words: @Composable (Modifier) -> Unit = { modifier ->
                AnswerDiffText(
                    remember(error) { diffCorrection(error.quote, error.correction) },
                    modifier.clearAndSetSemantics { contentDescription = description },
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            val kind: @Composable (Modifier) -> Unit = { modifier ->
                Text(
                    error.kind,
                    modifier,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                )
            }
            if (LocalDensity.current.fontScale > 1.3f) {
                Column(row, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    words(Modifier)
                    kind(Modifier)
                }
            } else {
                BoxWithConstraints(row) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        words(Modifier.weight(1f))
                        kind(Modifier.sizeIn(maxWidth = this@BoxWithConstraints.maxWidth * 0.4f))
                    }
                }
            }
        }
        if (errors.size < grade.errors.size) {
            OutlinedButton(onClick = { all = true }, size = ButtonSize.Small) {
                Text(stringResource(R.string.mindmaps_show_all, formatNumber(grade.errors.size.toDouble(), currentLocale())))
            }
        }
    }
}

@Composable
private fun ClosingRows(
    grade: WritingGrade,
    prompt: WritingPromptOutput,
    context: String?,
    question: String?,
    text: String,
    onAnswers: (() -> Unit)?,
    rewritable: Boolean,
) {
    var showErrors by rememberSaveable { mutableStateOf(false) }
    var showQuestion by rememberSaveable { mutableStateOf(false) }
    var showText by rememberSaveable { mutableStateOf(false) }
    val lines = prompt.lines?.toInt()
    val used =
        grade.estimatedLines ?: remember(text, prompt.charactersPerLine) { estimateWritingLines(text, prompt.charactersPerLine.toInt()) }
    val count =
        if (lines == null) {
            pluralStringResource(R.plurals.essay_about_lines, used, used)
        } else {
            pluralStringResource(R.plurals.essay_lines_used, lines, used, lines)
        }
    Column {
        if (grade.errors.isNotEmpty()) {
            DisclosureRow(
                stringResource(R.string.essay_corrections),
                showErrors,
                { showErrors = it },
                leading = null,
                meta = { Text(correctionCount(grade), style = MaterialTheme.zoonkType.data) },
            ) { WritingCorrections(grade) }
            RowDivider()
        }
        if (question != null) {
            DisclosureRow(stringResource(R.string.essay_question), showQuestion, { showQuestion = it }, leading = null) {
                Column(verticalArrangement = Arrangement.spacedBy(16.dp)) { WritingQuestionBody(context, question) }
            }
            RowDivider()
        }
        DisclosureRow(
            stringResource(R.string.essay_your_text),
            showText,
            { showText = it },
            leading = null,
            meta = { Text(count, style = MaterialTheme.zoonkType.data) },
        ) {
            WritingMarkedText(grade, lines, text)
        }
        if (onAnswers != null) {
            RowDivider()
            ListRow(
                headline = { Text(stringResource(R.string.goalcontent_written_answers)) },
                supporting = if (!rewritable) null else listRowDescription(stringResource(R.string.essay_answers_hint)),
                onClick = onAnswers,
            )
        }
    }
}

private fun wrongWords(
    quote: String,
    parts: List<AnswerDiffPart>,
): List<IntRange> {
    val words = mutableListOf<IntRange>()
    var from = 0
    for (part in parts) {
        if (part.kind == AnswerDiffKind.Right) continue
        for (word in part.text.split(WHITESPACE).filter(String::isNotEmpty)) {
            val start = quote.indexOf(word, from)
            if (start < 0) return listOf(quote.indices)
            from = start + word.length
            if (part.kind == AnswerDiffKind.Wrong) words += start until from
        }
    }
    return words.ifEmpty { listOf(quote.indices) }
}

private val WHITESPACE = Regex("\\s+")

@Composable
private fun WritingMarkedText(
    grade: WritingGrade,
    lines: Int?,
    text: String,
) {
    val stepStyle = SpanStyle(textDecoration = TextDecoration.Underline, color = MaterialTheme.zoonk.warningText)
    val ignoredStyle = SpanStyle(textDecoration = TextDecoration.LineThrough, color = MaterialTheme.colorScheme.onSurfaceVariant)
    val limit = grade.ignoredFrom?.coerceIn(0, text.length) ?: text.length
    val errors =
        remember(grade, text) {
            grade.errors
                .flatMap { error ->
                    val start = error.start.toInt()
                    wrongWords(
                        error.quote,
                        diffCorrection(error.quote, error.correction),
                    ).map { start + it.first until start + it.last + 1 }
                }.filter { it.first >= 0 && it.last < text.length && !it.isEmpty() }
        }
    val marked =
        remember(grade, text, stepStyle, ignoredStyle) {
            buildAnnotatedString {
                append(text)
                grade.nextStep?.quote?.takeIf { it.isNotEmpty() }?.let { quote ->
                    val start = text.indexOf(quote)
                    if (start >= 0) addStyle(stepStyle, start, start + quote.length)
                }
                errors.forEach { addStyle(SpanStyle(textDecoration = TextDecoration.Underline), it.first, it.last + 1) }
                if (limit < text.length) addStyle(ignoredStyle, limit, text.length)
            }
        }
    val errorMark = stringResource(R.string.essay_error_mark)
    val spoken =
        remember(text, errors, errorMark, limit) {
            StringBuilder(text.substring(0, limit))
                .apply {
                    errors
                        .map { it.last + 1 }
                        .distinct()
                        .sortedDescending()
                        .filter { it <= limit }
                        .forEach { insert(it, errorMark) }
                }.toString()
        }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (limit > 0) {
            Text(
                marked.subSequence(0, limit),
                Modifier.clearAndSetSemantics { contentDescription = spoken },
                style = MaterialTheme.typography.bodyLarge,
            )
        }
        if (limit < text.length) {
            Text(
                if (lines != null) stringResource(R.string.essay_past_line, lines) else stringResource(R.string.essay_past_limit),
                color = MaterialTheme.zoonk.warningText,
                style = MaterialTheme.zoonkType.data,
            )
            Text(marked.subSequence(limit, text.length), style = MaterialTheme.typography.bodyLarge)
        }
    }
}
