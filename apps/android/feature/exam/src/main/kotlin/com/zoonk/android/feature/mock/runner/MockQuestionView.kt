package com.zoonk.android.feature.mock.runner

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.indication
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.recode
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.essay.MAX_WRITING_CHARACTERS
import com.zoonk.android.feature.essay.WritingCount
import com.zoonk.android.feature.essay.WritingLineCount
import com.zoonk.android.feature.essay.WritingQuestionBody
import com.zoonk.android.feature.essay.writingCount
import com.zoonk.android.feature.player.language.countWords
import com.zoonk.android.feature.player.steps.StepPart
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.ChoiceRows
import com.zoonk.android.feature.questions.ItemSetText
import com.zoonk.android.feature.questions.ItemSupport
import com.zoonk.android.feature.questions.ListeningPlays
import com.zoonk.android.feature.questions.ListeningQuestions
import com.zoonk.android.feature.questions.ListeningStimulus
import com.zoonk.android.feature.questions.NumericAnswerField
import com.zoonk.android.feature.questions.PickRule
import com.zoonk.android.feature.questions.QuestionFormat
import com.zoonk.android.feature.questions.QuestionTitle
import com.zoonk.android.feature.questions.TrueFalseQuestion
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.feature.questions.TypedAnswerField
import com.zoonk.android.feature.questions.isMulti
import com.zoonk.android.feature.questions.picks
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.components.ObserveEdits
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.PickKeyOptions
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.focusOnShow
import com.zoonk.android.ui.components.writingAreaColors
import com.zoonk.android.ui.components.writingAreaFocusRing
import com.zoonk.android.ui.format.formatClock
import com.zoonk.android.ui.theme.LocalMoreContrast
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.MockExam
import com.zoonk.api.models.WritingPromptOutput
import kotlinx.coroutines.delay
import kotlin.time.Duration.Companion.seconds

/** What a mock's listening plays through: the app's one sound and this device's count of plays. */
class MockAudio(
    val speech: SpeechPlayer,
    val plays: ListeningPlays,
    val session: AuthenticatedSession?,
)

@Composable
internal fun MockSupport(
    run: MockRun,
    question: MockQuestion,
) {
    val previous = run.questions.getOrNull(run.position - 1)
    val set = question.question.set

    if (set != null && set.listening == null) ItemSetText(set, continued = previous?.question?.set?.id == set.id)
    if (!question.essay) ItemSupport(question.question)
}

/**
 * A question, or its [part] on a page of a spread: its material and the question on the screen's
 * page, what the learner answers with on the turn's. Beside its [passageBeside], it's the question
 * and the answer.
 */
@Composable
internal fun MockQuestionCard(
    viewModel: MockRunnerViewModel,
    run: MockRun,
    question: MockQuestion,
    passageBeside: Boolean,
    part: StepPart = StepPart.Whole,
) {
    val writing = question.writing.takeIf { question.essay }
    val focus = if (part.showsTurn) Modifier.focusOnShow(question.itemId) else Modifier
    Column(focus, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        if (part.showsScreen && !passageBeside) MockSupport(run, question)
        if (part.showsScreen) {
            if (writing != null) {
                // A written test's question reads as a practice question does: its topic, then the support text and what to write.
                StepTitle(writing.title)
                WritingQuestionBody(question.question.context, question.question.question)
            } else {
                if (question.question.format != QuestionFormat.TrueFalse) QuestionTitle(question.question.question)
            }
        }
        AnswerInput(viewModel, run, question, part)
    }
}

@Composable
private fun AnswerInput(
    viewModel: MockRunnerViewModel,
    run: MockRun,
    question: MockQuestion,
    part: StepPart,
) {
    val draft = run.drafts[question.itemId]
    val locked = run.pending || !run.moves.canChange(run.position)

    when {
        // A statement's card is the screen's and its options the turn's; every other answer is the turn's.
        question.question.format != QuestionFormat.TrueFalse && !part.showsTurn -> {}

        question.essay -> {
            EssayAnswer(viewModel, run, question, draft)
        }

        question.question.format == QuestionFormat.Numeric -> {
            NumberAnswer(viewModel, question, draft, locked)
        }

        question.question.format == QuestionFormat.Typed -> {
            WordAnswer(viewModel, draft, locked)
        }

        question.question.format == QuestionFormat.TrueFalse -> {
            TrueFalseQuestion(
                statement = question.question.question,
                words = run.view.trueFalseWords,
                allowBlank = run.view.scoring == MockExam.Scoring.NET && !run.moves.mustAnswer,
                check = null,
                picked = if (draft?.blankPicked == true) Answer.DontKnow else draft?.answer,
                enabled = !locked,
                onAnswer = { answer ->
                    if (answer is Answer.TrueFalse || !run.moves.mustAnswer) {
                        viewModel.answer(answer)
                    }
                },
                part = part,
            )
        }

        else -> {
            val labels = question.question.options.orEmpty()
            val select = question.question.select
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (select != null && select.isMulti) PickRule(select)
                PickKeyOptions(count = labels.size, enabled = !locked, onPick = viewModel::pickOption) {
                    ChoiceRows(
                        options = labels,
                        picked = draft?.answer.picks,
                        enabled = !locked,
                        multi = select.isMulti,
                        onPick = viewModel::pickOption,
                    )
                }
            }
        }
    }
}

@Composable
private fun NumberAnswer(
    viewModel: MockRunnerViewModel,
    question: MockQuestion,
    draft: MockDraft?,
    locked: Boolean,
) {
    NumericAnswerField(
        entry = question.question.entry,
        unit = question.question.unit,
        mark = null,
        enabled = !locked,
        onAnswer = viewModel::write,
        onSubmit = viewModel::answer,
        initialValue = (draft?.answer as? Answer.Numeric)?.value,
    )
}

@Composable
private fun WordAnswer(
    viewModel: MockRunnerViewModel,
    draft: MockDraft?,
    locked: Boolean,
) {
    TypedAnswerField(
        mark = null,
        enabled = !locked,
        onAnswer = { viewModel.write(it) },
        onSubmit = viewModel::answer,
        initialText = (draft?.answer as? Answer.Text)?.text.orEmpty(),
    )
}

/** A written answer's count: its lines against the limit, or its words once it has some where the question has none. */
@Composable
internal fun mockEssayCount(
    run: MockRun,
    question: MockQuestion,
): WritingCount? {
    val text = (run.drafts[question.itemId]?.answer as? Answer.Text)?.text.orEmpty()
    question.writing?.let { return writingCount(text, it) }
    val words = countWords(text)
    return if (words > 0) WritingCount(pluralStringResource(R.plurals.mock_words, words, words), over = false, share = null) else null
}

/** The count in the runner's pinned row, so it stays in view however long the answer grows. */
@Composable
internal fun MockEssayCount(
    run: MockRun,
    question: MockQuestion,
) {
    mockEssayCount(run, question)?.let { WritingLineCount(it, meter = false) }
}

@Composable
private fun EssayAnswer(
    viewModel: MockRunnerViewModel,
    run: MockRun,
    question: MockQuestion,
    draft: MockDraft?,
) {
    val text = (draft?.answer as? Answer.Text)?.text.orEmpty()
    val field = rememberTextFieldState(text)
    field.ObserveEdits { viewModel.write(Answer.Text(it)) }
    val count = mockEssayCount(run, question)
    val label = stringResource(R.string.questions_your_answer)

    OutlinedTextField(
        state = field,
        maxLength = MAX_WRITING_CHARACTERS,
        modifier = Modifier.fillMaxWidth().heightIn(min = ESSAY_HEIGHT).semantics { count?.let { stateDescription = it.line } },
        readOnly = run.pending,
        colors = writingAreaColors(),
        focusRing = writingAreaFocusRing(),
        label = label,
        lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = ESSAY_LINES),
    )
}

/** A recording keeps playing while the learner answers its questions, as in the exam: it's keyed by its set. */
@Composable
internal fun MockRecording(
    viewModel: MockRunnerViewModel,
    run: MockRun,
    question: MockQuestion,
    audio: MockAudio,
) {
    val set = question.question.set ?: return
    val listening = set.listening ?: return
    val session = audio.session ?: return
    val onRecording = run.questions.filter { it.question.set?.id == set.id }

    ListeningStimulus(
        listening = listening,
        playsKey = "${run.view.blockId}:${set.id}",
        session = session,
        speech = audio.speech,
        plays = audio.plays,
        countedElsewhere = run.played(set.id),
        count = { viewModel.play(set.id) },
        questions = ListeningQuestions(onRecording.indexOfFirst { it.itemId == question.itemId }, onRecording.map { it.question.question }),
    )
}

/** A cell of the answer sheet: blank, answered, marked not sure or the one on screen, never by color alone. */
@Composable
internal fun QuestionCell(
    run: MockRun,
    index: Int,
    question: MockQuestion,
    onPick: (Int) -> Unit,
    modifier: Modifier,
) {
    val draft = run.drafts[question.itemId]
    val answered = run.isCountedAsAnswered(question.itemId)
    val unsure = draft?.unsure == true
    val current = index == run.position
    val enabled = run.moves.canOpen(index)
    val shape = RoundedCornerShape(10.dp)
    // A written test's questions are numbered, so two of them don't look the same.
    val writtenNumber = run.sectionPlace(question, index)?.takeIf { question.essay }?.number
    val number =
        if (question.essay) {
            writtenPlace(
                question.writing,
                question.question.area,
            )
        } else {
            stringResource(R.string.mock_question_number, question.number)
        }
    val name = if (unsure) stringResource(R.string.mock_cell_unsure, number) else number
    val states = if (answered) stringResource(R.string.mock_cell_answered) else ""
    // The current one has a bar under its number and every one marked not sure its bookmark; an answered one is
    // filled, amber when marked, the web's: never a ring, except the amber one more contrast asks for. A blank one
    // stays blank, so a mark never hides an answer still missing.
    val amber = unsure && answered
    val moreContrast = LocalMoreContrast.current
    val border =
        when {
            amber && moreContrast -> MaterialTheme.zoonk.warning
            answered -> Color.Transparent
            else -> MaterialTheme.colorScheme.outlineVariant
        }
    val fill =
        when {
            amber -> MaterialTheme.zoonk.warning.copy(alpha = UNSURE_TINT)
            answered -> MaterialTheme.zoonk.selectedTint
            else -> Color.Transparent
        }

    val interactions = remember { MutableInteractionSource() }

    Box(
        modifier
            .heightIn(min = 48.dp)
            .clickable(interactionSource = interactions, indication = null, enabled = enabled) { onPick(index) }
            .clearAndSetSemantics {
                contentDescription = name
                stateDescription = states
                selected = current
                role = Role.Button
            },
        contentAlignment = Alignment.Center,
    ) {
        Box(
            Modifier
                .fillMaxWidth()
                .heightIn(min = 44.dp)
                .alpha(if (enabled) 1f else DISABLED_ALPHA)
                .clip(shape)
                .background(fill)
                .border(if (amber) 2.dp else 1.dp, border, shape)
                .indication(interactions, ripple()),
            contentAlignment = Alignment.Center,
        ) {
            CellLabel(question, writtenNumber, strong = answered || current)
            if (unsure) UnsureMark(Modifier.align(Alignment.TopEnd).padding(3.dp).size(10.dp))
            if (current) {
                Box(
                    Modifier
                        .align(Alignment.BottomCenter)
                        .padding(start = 12.dp, end = 12.dp, bottom = 6.dp)
                        .fillMaxWidth()
                        .height(2.dp)
                        .background(MaterialTheme.colorScheme.onSurface, CircleShape),
                )
            }
        }
    }
}

/** Not sure is the Not sure button's own mark, never its color alone; on the result it takes the amber of the words beside it. */
@Composable
internal fun UnsureMark(
    modifier: Modifier = Modifier,
    tint: Color = MaterialTheme.zoonk.warning,
) {
    Icon(painterResource(R.drawable.ic_bookmark_filled), contentDescription = null, modifier = modifier, tint = tint)
}

@Composable
private fun CellLabel(
    question: MockQuestion,
    writtenNumber: Int?,
    strong: Boolean,
) {
    if (question.essay && writtenNumber == null) {
        Icon(painterResource(R.drawable.ic_pencil_line), contentDescription = null, modifier = Modifier.size(16.dp))
    } else {
        Text(
            (writtenNumber ?: question.number).toString(),
            color =
                if (strong) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            softWrap = false,
            style = MaterialTheme.typography.labelLarge.withTabularFigures(),
        )
    }
}

/** A question's own clock, from when it appeared ([rememberItemStart]); it leaves the question when it runs out. */
@Composable
internal fun ItemCountdown(
    seconds: Int,
    startedAt: Long,
    onTimeUp: () -> Unit,
) {
    val clock = LocalClock.current
    var remaining by remember(startedAt) { mutableStateOf((startedAt + seconds * MS_PER_SECOND - clock.millis()).coerceAtLeast(0)) }
    val label = stringResource(R.string.mock_time_left_question)

    LaunchedEffect(startedAt) {
        while (true) {
            remaining = (startedAt + seconds * MS_PER_SECOND - clock.millis()).coerceAtLeast(0)
            if (remaining == 0L) {
                onTimeUp()
                return@LaunchedEffect
            }
            delay(1.seconds)
        }
    }

    Row(
        Modifier.clearAndSetSemantics { contentDescription = "$label ${formatClock(remaining)}" },
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(painterResource(R.drawable.ic_timer), contentDescription = null, modifier = Modifier.size(14.dp))
        Text(formatClock(remaining), style = MaterialTheme.typography.labelMedium.withTabularFigures())
    }
}

/**
 * When [itemId] appeared, kept above the pages its clock moves between, so the book opening or closing never
 * starts the question's clock again.
 */
@Composable
internal fun rememberItemStart(itemId: String): Long {
    val clock = LocalClock.current
    return key(itemId) { rememberSaveable { clock.millis() } }
}

/** The API's longest written answer. */
private const val ESSAY_LINES = 10
private val ESSAY_HEIGHT = 288.dp
private const val MS_PER_SECOND = 1000L

/** Material's disabled emphasis. */
private const val DISABLED_ALPHA = 0.38f

/** Main's `bg-warning/14`. */
private const val UNSURE_TINT = 0.14f

internal val MockExam.trueFalseWords: TrueFalseWords
    get() = trueFalseLabels.recode()
