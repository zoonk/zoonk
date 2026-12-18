package com.zoonk.android.feature.mock.result

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Stable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.findRootCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.recode
import com.zoonk.android.feature.feedback.FeedbackTarget
import com.zoonk.android.feature.feedback.ReportProblemMenu
import com.zoonk.android.feature.mock.mockQuestionPlace
import com.zoonk.android.feature.mock.mockSectionTitle
import com.zoonk.android.feature.mock.runner.UnsureMark
import com.zoonk.android.feature.mock.runner.trueFalseWords
import com.zoonk.android.feature.questions.Citation
import com.zoonk.android.feature.questions.ItemCitationNote
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.feature.questions.ItemSet
import com.zoonk.android.feature.questions.ItemSetText
import com.zoonk.android.feature.questions.ItemSupport
import com.zoonk.android.feature.questions.ItemText
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.feature.questions.trueFalseLabel
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.CountTab
import com.zoonk.android.ui.components.CountTabs
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.MeterPart
import com.zoonk.android.ui.components.MeterParts
import com.zoonk.android.ui.components.MistakeAnswer
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.iconButtonEdge
import com.zoonk.android.ui.components.rowMarkSize
import com.zoonk.android.ui.format.FACT_SEPARATOR
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.FeedbackSubmissionContext
import com.zoonk.api.models.MockExam
import com.zoonk.api.models.MockExamReviewInner
import com.zoonk.api.models.MockExamSectionsInner
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/**
 * Where the learner is in the questions to review. A phone and a tablet read them on the page and an
 * open book on the page after the fold, and folding recreates the screen, so the screen saves the
 * question at the top of what they read. It's noted as the learner scrolls, since the screen lays out
 * again without its fold before it's saved. The list shown next brings that question back to its top once.
 */
@Stable
internal class ReviewPlace(
    private var anchor: Int?,
) {
    private val entries = HashMap<Int, LayoutCoordinates>()
    private var list: LayoutCoordinates? = null
    private var listAt: Offset? = null
    private var restoresRunning = 0

    /** The question a list shown now brings to its top. */
    fun restoring(): Int? = anchor

    /** Brings that question back with [scroll]; where the list passes on the way isn't where the learner is. */
    fun restore(
        scope: CoroutineScope,
        scroll: suspend () -> Unit,
    ) {
        restoresRunning++
        scope.launch { scroll() }.invokeOnCompletion { restoresRunning-- }
    }

    fun entryPlaced(
        index: Int,
        coordinates: LayoutCoordinates,
    ) {
        entries[index] = coordinates
    }

    /** Notes where the learner is once a list they see moves, which a scroll does; a list just placed somewhere new hasn't. */
    fun listMoved(coordinates: LayoutCoordinates) {
        val at = coordinates.positionInWindow()
        val scrolled = coordinates === list && at != listAt
        list = coordinates
        listAt = at
        if (!scrolled || restoresRunning > 0) return

        anchor = entries.filterValues { it.isAttached && it.boundsInWindow().height > 0f }.keys.minOrNull()
    }

    companion object {
        val Saver = Saver<ReviewPlace, Int>(save = { it.anchor ?: -1 }, restore = { ReviewPlace(anchor = it.takeIf { at -> at >= 0 }) })
    }
}

@Composable
internal fun rememberReviewPlace(): ReviewPlace = rememberSaveable(saver = ReviewPlace.Saver) { ReviewPlace(anchor = null) }

/** A view of the answers: one outcome, or the ones the learner marked as unsure, which went one way or another too. */
internal enum class AnswerView(
    val outcome: MockExamReviewInner.Outcome?,
) {
    Right(MockExamReviewInner.Outcome.RIGHT),
    Wrong(MockExamReviewInner.Outcome.WRONG),
    Partial(MockExamReviewInner.Outcome.PARTIAL),
    Blank(MockExamReviewInner.Outcome.BLANK),
    Unsure(null),
    ;

    fun holds(entry: MockExamReviewInner): Boolean = if (outcome == null) entry.unsure else entry.outcome == outcome
}

/** The view that opens first: what needs looking at most. */
private val FIRST_VIEWS = listOf(AnswerView.Wrong, AnswerView.Blank, AnswerView.Partial, AnswerView.Unsure, AnswerView.Right)

/** Inside the unsure view: the misses first. */
private val UNSURE_ORDER = listOf(AnswerView.Wrong, AnswerView.Blank, AnswerView.Partial, AnswerView.Right)

/**
 * Main's `MockReview`: every question the learner sat, under the meter of how they went. Each part of the meter is a
 * tab with its count, and the bookmark the learner set during the exam is one more, apart from them, since an unsure
 * answer also went right or wrong. A row shows the question and the right answer, and opens in place to the passage,
 * both answers and why. [tab] is the view the learner picked, kept above the steps as [opened] is.
 */
@Composable
internal fun AnswersReview(
    view: MockExam,
    app: AppContainer,
    place: ReviewPlace,
    opened: List<String>,
    onToggle: (String) -> Unit,
    tab: String?,
    onTab: (String) -> Unit,
) {
    val review = view.review
    if (review.isEmpty()) return
    val counts = AnswerView.entries.associateWith { shown -> review.count(shown::holds) }
    // The meter's order, what went right first, then the bookmark's.
    val views = AnswerView.entries.filter { counts.getValue(it) > 0 }
    val shown = views.firstOrNull { it.name == tab } ?: FIRST_VIEWS.firstOrNull { it in views } ?: return

    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        AnswerMeter(counts)
        CountTabs(
            tabs = views.map { CountTab(viewWord(it), counts.getValue(it), mark = { ViewMark(it) }) },
            selected = views.indexOf(shown),
            onPick = { onTab(views[it].name) },
            apart = AnswerView.Unsure in views && views.size > 1,
        )
        AnswerRows(view, shown, app, place, opened, onToggle)
    }
}

@Composable
private fun viewWord(shown: AnswerView): String =
    stringResource(
        when (shown) {
            AnswerView.Right -> R.string.mock_result_right
            AnswerView.Wrong -> R.string.mock_result_wrong
            AnswerView.Partial -> R.string.mock_result_partly_right
            AnswerView.Blank -> R.string.mock_result_blank
            AnswerView.Unsure -> R.string.mock_not_sure
        },
    )

@Composable
private fun ViewMark(shown: AnswerView) {
    val outcome = shown.outcome
    if (outcome == null) BookmarkMark() else OutcomeMark(outcome)
}

/** The bookmark as large as a row's mark, its ink on the edge it starts from. */
@Composable
private fun BookmarkMark() {
    MarkIcon(R.drawable.ic_bookmark_filled, size = MARK, tint = MaterialTheme.zoonk.warningText)
}

/** How the answers went as one meter: right, wrong, partly right, then blank on the track. */
@Composable
private fun AnswerMeter(counts: Map<AnswerView, Int>) {
    val parts =
        listOf(
            AnswerView.Right to MeterPart.Fill.Solid(MaterialTheme.colorScheme.tertiary),
            AnswerView.Wrong to MeterPart.Fill.Solid(MaterialTheme.zoonk.destructive),
            AnswerView.Partial to MeterPart.Fill.Solid(MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.7f)),
            AnswerView.Blank to MeterPart.Fill.Track,
        )
    MeterParts(
        parts
            .filter { (shown) ->
                counts.getValue(shown) > 0
            }.map { (shown, fill) -> MeterPart(fill, counts.getValue(shown).toFloat()) },
    )
}

/** A group of rows under its header: an outcome's mark and count in the unsure view, or a section's name. */
private class AnswerGroup(
    val outcome: AnswerView?,
    val section: MockExamSectionsInner?,
    val entries: List<IndexedValue<MockExamReviewInner>>,
)

/**
 * The rows [shown] holds, in exam order, under their section's name when the paper has several, since each section
 * numbers from 1. The unsure view groups them by how they went, the misses first, and has no bookmark on its rows.
 */
@Composable
private fun AnswerRows(
    view: MockExam,
    shown: AnswerView,
    app: AppContainer,
    place: ReviewPlace,
    opened: List<String>,
    onToggle: (String) -> Unit,
) {
    val words = view.trueFalseWords
    val questionSections = view.sections.filter { it.questions > 0 }
    val several = questionSections.size > 1
    val sectionOf = { entry: MockExamReviewInner ->
        entry.section?.let { at -> questionSections.firstOrNull { it.index == at } }?.takeIf { several }
    }
    val entries = view.review.withIndex().filter { shown.holds(it.value) }
    val groups =
        when {
            shown == AnswerView.Unsure -> {
                UNSURE_ORDER.map { outcome -> AnswerGroup(outcome, null, entries.filter { outcome.holds(it.value) }) }
            }

            several -> {
                entries.groupBy { sectionOf(it.value) }.map { (section, rows) -> AnswerGroup(null, section, rows) }
            }

            else -> {
                listOf(AnswerGroup(null, null, entries))
            }
        }.filter { it.entries.isNotEmpty() }
    val scope = rememberCoroutineScope()
    val requesters = remember(view.review.size) { List(view.review.size) { BringIntoViewRequester() } }
    val restore = remember { Restore(place.restoring()) }

    Column(Modifier.onGloballyPositioned(place::listMoved)) {
        groups.forEachIndexed { at, group ->
            GroupHeader(group, first = at == 0)
            group.entries.forEachIndexed { row, (index, entry) ->
                if (row > 0) HorizontalDivider()
                val key = "$REVIEW${entry.itemId}"
                ReviewEntry(
                    entry,
                    sectionTitle = sectionOf(entry)?.let { mockSectionTitle(it) },
                    showsUnsure = shown != AnswerView.Unsure,
                    open = key in opened,
                    onToggle = { onToggle(key) },
                    words,
                    app,
                    Modifier.bringIntoViewRequester(requesters[index]).onPlaced { coordinates ->
                        place.entryPlaced(index, coordinates)
                        if (restore.at == index && !restore.done) {
                            restore.done = true
                            place.restore(scope) {
                                // Asked to show a rect as tall as the window, whatever scrolls the page brings the question's top to its own.
                                val window = coordinates.findRootCoordinates().size
                                requesters[index].bringIntoView(Rect(0f, 0f, coordinates.size.width.toFloat(), window.height.toFloat()))
                            }
                        }
                    },
                )
            }
        }
    }
}

@Composable
private fun GroupHeader(
    group: AnswerGroup,
    first: Boolean,
) {
    val outcome = group.outcome
    val title = group.section?.let { mockSectionTitle(it) }
    if (outcome == null && title == null) return
    val style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium)
    val count = formatNumber(group.entries.size.toDouble(), currentLocale())
    val spoken = outcome?.let { "${viewWord(it)}, $count" } ?: title.orEmpty()

    CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onSurfaceVariant) {
        Row(
            Modifier
                .padding(top = if (first) 0.dp else 16.dp, bottom = 4.dp)
                .clearAndSetSemantics {
                    heading()
                    contentDescription = spoken
                },
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            outcome?.outcome?.let { OutcomeMark(it, size = GROUP_MARK) }
            Text(title ?: count, style = if (title == null) style.mono() else style)
        }
    }
}

private fun TextStyle.mono(): TextStyle = copy(fontFamily = GeistMono).withTabularFigures()

private class Restore(
    val at: Int?,
) {
    var done = false
}

/** Where the question sits and what it tests, shown once it opens: its number, its section's name when there are several, its subject and topic. */
@Composable
private fun entryFacts(
    entry: MockExamReviewInner,
    sectionTitle: String?,
): String =
    factsLine(
        entry.total?.let { mockQuestionPlace(entry.number.toInt(), it.toInt()) }
            ?: stringResource(R.string.mock_result_question, entry.number.toInt()),
        sectionTitle,
        entry.area,
        entry.topic,
    )

@Composable
private fun outcomeLabel(entry: MockExamReviewInner): String? =
    when (entry.outcome) {
        MockExamReviewInner.Outcome.UNKNOWN_DEFAULT_OPEN_API -> null
        MockExamReviewInner.Outcome.BLANK -> stringResource(R.string.mock_result_blank)
        MockExamReviewInner.Outcome.PARTIAL -> stringResource(R.string.mock_result_partly_right)
        MockExamReviewInner.Outcome.RIGHT -> stringResource(R.string.mock_result_right)
        MockExamReviewInner.Outcome.WRONG -> stringResource(R.string.mock_result_wrong)
    }

/** [facts] followed, when the learner marked it, by Not sure in amber with its bookmark, which a wrapped line keeps together. */
@Composable
internal fun UnsureFacts(
    facts: String,
    unsure: Boolean,
    modifier: Modifier = Modifier,
) {
    if (!unsure) {
        if (facts.isNotEmpty()) Text(facts, modifier)
        return
    }
    val amber = MaterialTheme.zoonk.warningText
    Text(
        buildAnnotatedString {
            if (facts.isNotEmpty()) append(facts + FACT_SEPARATOR)
            withStyle(SpanStyle(color = amber)) {
                appendInlineContent(UNSURE_MARK, " ")
                append("\u00A0")
                append(stringResource(R.string.mock_not_sure))
            }
        },
        modifier,
        inlineContent =
            mapOf(
                UNSURE_MARK to
                    InlineTextContent(Placeholder(1.em, 1.em, PlaceholderVerticalAlign.TextCenter)) {
                        UnsureMark(Modifier.fillMaxSize(), tint = amber)
                    },
            ),
    )
}

@Composable
private fun ReviewEntry(
    entry: MockExamReviewInner,
    sectionTitle: String?,
    showsUnsure: Boolean,
    open: Boolean,
    onToggle: () -> Unit,
    words: TrueFalseWords,
    app: AppContainer,
    modifier: Modifier,
) {
    val muted = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant)
    val unsure = showsUnsure && entry.unsure

    // The mark says how it went and the line under the question the right answer; which question it is, its subject
    // and topic show once it opens. TalkBack hears how it went, and the bookmark, with the question.
    Column(modifier) {
        ListRow(
            headline = { ItemLine(entry.question, maxLines = if (open) Int.MAX_VALUE else 2) },
            supporting = { RightAnswerLine(entry, words) },
            stateDescription =
                listOfNotNull(
                    outcomeLabel(entry),
                    stringResource(R.string.mock_not_sure).takeIf { entry.unsure },
                ).factsLine(),
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            onClick = onToggle,
            expanded = open,
            lead = { OutcomeMark(entry.outcome) },
            meta = if (unsure) ({ BookmarkMark() }) else null,
        )
        if (open) {
            Column(Modifier.padding(top = 4.dp, bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    entryFacts(entry, sectionTitle),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                )
                // A row opens on its own, so a passage shared with the question before it shows whole.
                entry.set?.let { ItemSetText(it.recode<_, ItemSet>(), continued = false) }
                ItemSupport(
                    context = entry.context,
                    image = entry.image?.recode(),
                    visual = entry.visual?.recode(),
                    contextStyle = muted,
                )
                ReviewAnswers(entry, words)
                entry.explanation?.let { ItemText(it, style = MaterialTheme.typography.bodyMedium) }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.weight(1f)) { entry.citation?.let { ItemCitationNote(it.recode<_, Citation>()) } }
                    Box(Modifier.iconButtonEdge(ButtonEdge.End)) {
                        ReportProblemMenu(app, FeedbackTarget("mock-review", FeedbackSubmissionContext.ContentKind.ITEM, entry.itemId))
                    }
                }
            }
        }
    }
}

/** The right answer as the learner gave it when it accepts several, otherwise the key. */
private fun rightAnswer(entry: MockExamReviewInner): String? =
    if (entry.outcome == MockExamReviewInner.Outcome.RIGHT) entry.learnerAnswer ?: entry.correctAnswer else entry.correctAnswer

/**
 * Under the question: its number, then the right answer after a check. A true-or-false key is worded instead, since on
 * an exam that answers "right" or "wrong", a check beside "Wrong" would read as two verdicts.
 */
@Composable
private fun RightAnswerLine(
    entry: MockExamReviewInner,
    words: TrueFalseWords,
) {
    val key = rightAnswer(entry)
    val worded =
        key?.takeIf { entry.format == MockExamReviewInner.Format.TRUE_FALSE && (it == "true" || it == "false") }?.let {
            stringResource(R.string.mock_result_answer_key, trueFalseLabel(it == "true", words))
        }
    val style = LocalTextStyle.current

    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(formatNumber(entry.number.toDouble(), currentLocale()), style = style.mono(), maxLines = 1)
        when {
            worded != null -> {
                Text(worded, Modifier.padding(start = 4.dp), maxLines = 1, overflow = TextOverflow.Ellipsis)
            }

            key != null -> {
                Row(
                    Modifier.padding(start = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(
                        painterResource(R.drawable.ic_check),
                        contentDescription = stringResource(R.string.mock_result_right_answer),
                        modifier = Modifier.size(rowMarkSize() * CHECK_SHARE),
                        tint = MaterialTheme.colorScheme.onTertiaryContainer,
                    )
                    ReviewLine(key, entry, words, maxLines = 1)
                }
            }
        }
    }
}

/** Main's `OutcomeIcon`: how a question went, as one mark at a row's start, on its tab and over its group. */
@Composable
private fun OutcomeMark(
    outcome: MockExamReviewInner.Outcome,
    size: Dp = MARK,
) {
    when (outcome) {
        MockExamReviewInner.Outcome.RIGHT -> {
            MarkIcon(R.drawable.ic_check, size = size, tint = MaterialTheme.colorScheme.onTertiaryContainer)
        }

        MockExamReviewInner.Outcome.WRONG -> {
            MarkIcon(R.drawable.ic_close, size = size, tint = MaterialTheme.colorScheme.error)
        }

        MockExamReviewInner.Outcome.PARTIAL -> {
            MarkIcon(R.drawable.ic_contrast, size = size, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }

        MockExamReviewInner.Outcome.BLANK -> {
            MarkIcon(R.drawable.ic_radio_button_unchecked, size = size, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }

        MockExamReviewInner.Outcome.UNKNOWN_DEFAULT_OPEN_API -> {
            return
        }
    }
}

/**
 * Main's review answers: a right answer shows once, as the learner gave it, since a typed question can accept more
 * than one; any other shows theirs over the right one.
 */
@Composable
private fun ReviewAnswers(
    entry: MockExamReviewInner,
    words: TrueFalseWords,
) {
    val isRight = entry.outcome == MockExamReviewInner.Outcome.RIGHT
    val yours = entry.learnerAnswer.takeUnless { isRight }
    val right = if (isRight) entry.learnerAnswer ?: entry.correctAnswer else entry.correctAnswer

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        yours?.let { MistakeAnswer(right = false) { ReviewLine(it, entry, words) } }
        right?.let { MistakeAnswer(right = true) { ReviewLine(it, entry, words) } }
    }
}

/** A statement's verdict in the exam's words, a typed answer as plain text so `__init__` keeps its underscores. */
@Composable
private fun ReviewLine(
    answer: String,
    entry: MockExamReviewInner,
    words: TrueFalseWords,
    maxLines: Int = Int.MAX_VALUE,
) {
    when {
        entry.format == MockExamReviewInner.Format.TRUE_FALSE && (answer == "true" || answer == "false") -> {
            ItemLine(trueFalseLabel(answer == "true", words), maxLines = maxLines)
        }

        entry.format == MockExamReviewInner.Format.TYPED -> {
            Text(answer, maxLines = maxLines, overflow = TextOverflow.Ellipsis)
        }

        else -> {
            ItemLine(answer, maxLines = maxLines)
        }
    }
}

private const val REVIEW = "review:"

/** A row's mark, as `MarkIcon` sizes it: the row's mark slot. */
private val MARK = 16.dp

/** Main's `size-3.5` beside a group's count. */
private val GROUP_MARK = 14.dp

/** Main's `size-3` check beside a row's right answer, of the row's mark. */
private const val CHECK_SHARE = 0.75f
private const val UNSURE_MARK = "unsure"
