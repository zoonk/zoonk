package com.zoonk.android.feature.mock.result

import androidx.compose.foundation.border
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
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
import com.zoonk.android.feature.questions.ItemText
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.feature.questions.trueFalseLabel
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.MistakeAnswer
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.iconButtonEdge
import com.zoonk.android.ui.components.rowMarkSize
import com.zoonk.android.ui.format.FACT_SEPARATOR
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.FeedbackSubmissionContext
import com.zoonk.api.models.MockExam
import com.zoonk.api.models.MockExamReviewInner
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

/**
 * Main's `MockReview`: every question the learner missed or wasn't sure of as rows of one list, each
 * saying what it asked and which it was. A row opens in place to its passage, the answers and why.
 */
@Composable
internal fun ReviewSection(
    view: MockExam,
    app: AppContainer,
    place: ReviewPlace,
    opened: List<String>,
    onToggle: (String) -> Unit,
) {
    if (view.review.isEmpty()) return
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        SectionHeader(stringResource(R.string.goalcontent_to_review), detail = formatNumber(view.review.size.toDouble(), currentLocale()))
        ReviewList(view, app, place, opened, onToggle)
    }
}

@Composable
private fun ReviewList(
    view: MockExam,
    app: AppContainer,
    place: ReviewPlace,
    opened: List<String>,
    onToggle: (String) -> Unit,
) {
    val words = view.trueFalseWords
    val severalQuestionSections = view.sections.count { it.questions > 0 } > 1
    val scope = rememberCoroutineScope()
    val requesters = remember(view.review.size) { List(view.review.size) { BringIntoViewRequester() } }
    val restore = remember { Restore(place.restoring()) }

    Column(Modifier.onGloballyPositioned(place::listMoved)) {
        view.review.forEachIndexed { index, entry ->
            if (index > 0) HorizontalDivider()
            val key = "$REVIEW${entry.itemId}"
            val section =
                entry.section?.let { sectionIndex ->
                    view.sections.firstOrNull { severalQuestionSections && it.index == sectionIndex }
                }
            ReviewEntry(
                entry,
                sectionTitle = section?.let { mockSectionTitle(it) },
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

private class Restore(
    val at: Int?,
) {
    var done = false
}

/** The row says which question it is, how it went and, in amber with its bookmark, whether the learner wasn't sure. */
@Composable
private fun entryPlace(
    entry: MockExamReviewInner,
    sectionTitle: String?,
): String =
    factsLine(
        entry.total?.let { mockQuestionPlace(entry.number.toInt(), it.toInt()) }
            ?: stringResource(R.string.mock_result_question, entry.number.toInt()),
        sectionTitle ?: entry.area,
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
                        UnsureMark(Modifier.fillMaxSize())
                    },
            ),
    )
}

@Composable
private fun ReviewEntry(
    entry: MockExamReviewInner,
    sectionTitle: String?,
    open: Boolean,
    onToggle: () -> Unit,
    words: TrueFalseWords,
    app: AppContainer,
    modifier: Modifier,
) {
    val muted = MaterialTheme.zoonkType.shortReading.copy(color = MaterialTheme.colorScheme.onSurfaceVariant)

    val facts = listOfNotNull(entryPlace(entry, sectionTitle), outcomeLabel(entry)).factsLine()

    // The mark says how it went at a glance; which question it is shows once it opens, and TalkBack hears it with the question.
    Column(modifier) {
        ListRow(
            headline = { ItemLine(entry.question, maxLines = if (open) Int.MAX_VALUE else 2) },
            stateDescription = listOfNotNull(facts, stringResource(R.string.mock_not_sure).takeIf { entry.unsure }).factsLine(),
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            onClick = onToggle,
            expanded = open,
            leading = { OutcomeMark(entry.outcome) },
        )
        if (open) {
            Column(Modifier.padding(top = 4.dp, bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(Modifier.clearAndSetSemantics {}) {
                    CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onSurfaceVariant) {
                        ProvideTextStyle(MaterialTheme.typography.bodyMedium) { UnsureFacts(facts, unsure = entry.unsure) }
                    }
                }
                // A row opens on its own, so a passage shared with the question before it shows whole.
                entry.set?.let { ItemSetText(it.recode<_, ItemSet>(), continued = false) }
                entry.context?.let { ItemText(it, style = muted) }
                ReviewAnswers(entry, words)
                entry.explanation?.let { ItemText(it, style = MaterialTheme.zoonkType.shortReading) }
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

/** Main's `OutcomeMark`: how a question went, as one mark at the row's start. */
@Composable
private fun OutcomeMark(outcome: MockExamReviewInner.Outcome) {
    when (outcome) {
        MockExamReviewInner.Outcome.RIGHT -> {
            MarkIcon(R.drawable.ic_check, tint = MaterialTheme.colorScheme.onTertiaryContainer)
        }

        MockExamReviewInner.Outcome.WRONG -> {
            MarkIcon(R.drawable.ic_close, tint = MaterialTheme.colorScheme.error)
        }

        MockExamReviewInner.Outcome.PARTIAL -> {
            MarkIcon(R.drawable.ic_contrast, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }

        MockExamReviewInner.Outcome.BLANK -> {
            Box(
                Modifier.size(rowMarkSize()).border(1.5.dp, MaterialTheme.colorScheme.onSurfaceVariant, CircleShape),
            )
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
) {
    when {
        entry.format == MockExamReviewInner.Format.TRUE_FALSE && (answer == "true" || answer == "false") -> {
            ItemLine(trueFalseLabel(answer == "true", words))
        }

        entry.format == MockExamReviewInner.Format.TYPED -> {
            Text(answer)
        }

        else -> {
            ItemLine(answer)
        }
    }
}

private const val REVIEW = "review:"
private const val UNSURE_MARK = "unsure"
