package com.zoonk.android.feature.conversation

import androidx.annotation.DrawableRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.session.StudyBlockSkipAction
import com.zoonk.android.feature.session.TaskBlockMenu
import com.zoonk.android.ui.components.HeldSlot
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.MarkedLine
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.isWideLayout
import com.zoonk.android.ui.format.FACT_SEPARATOR
import com.zoonk.android.ui.format.withWords
import com.zoonk.android.ui.scaffold.TaskAside
import com.zoonk.android.ui.scaffold.TaskExitConfirmation
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.pageFold
import com.zoonk.android.ui.scaffold.supportingPaneBeside
import com.zoonk.android.ui.scaffold.taskAsideBeside
import com.zoonk.api.models.ExamSpeakingTask
import com.zoonk.api.models.LanguageCheckpointCallPreparing
import com.zoonk.api.models.LanguageConversation
import com.zoonk.api.models.LanguageConversationIntro
import com.zoonk.api.models.LanguageConversationIntroObjectivesInner
import com.zoonk.api.models.SpeakingMockExam

internal val CALL_COLUMN = 640.dp
private val CALL_ITEM_MARGIN = 16.dp

/** The task's bar keeps its own 16dp sides, so its actions line up with the items' text. */
private val CALL_BAR_WIDTH = CALL_COLUMN - CALL_ITEM_MARGIN * 2
private val MARK_MIN = 40.dp

/**
 * A call's task frame: its [content] in one column, and [aside] beside it where there's room (main's
 * task aside from `lg`); where there isn't, [content] is told so and shows it inline. On wide
 * windows the main action sits at its own width at the bar's end. With [introNote], an unfolded
 * book's fold docks the bar under [aside]. The intro note scrolls on the page holding the bar.
 * A [centered] list centers its items while they fit and scrolls from the top once they don't.
 */
@Composable
internal fun CallFrame(
    title: @Composable () -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
    listState: LazyListState = rememberLazyListState(),
    exitConfirmation: TaskExitConfirmation? = null,
    header: (@Composable () -> Unit)? = null,
    floating: (@Composable BoxScope.() -> Unit)? = null,
    listModifier: Modifier = Modifier,
    bottomBar: (@Composable () -> Unit)? = null,
    note: (@Composable () -> Unit)? = null,
    aside: (@Composable ColumnScope.() -> Unit)? = null,
    introNote: (@Composable (Modifier) -> Unit)? = null,
    lonePage: Boolean = false,
    centered: Boolean = false,
    blockSkip: StudyBlockSkipAction = StudyBlockSkipAction(),
    content: LazyListScope.(asideBeside: Boolean) -> Unit,
) {
    val wide = isWideLayout()
    val bar: (@Composable () -> Unit)? =
        bottomBar?.let { bar ->
            {
                CompositionLocalProvider(LocalWideBar provides wide) {
                    Box(
                        Modifier.fillMaxWidth(),
                        Alignment.Center,
                    ) { Box(Modifier.widthIn(max = CALL_BAR_WIDTH).fillMaxWidth(), Alignment.CenterEnd) { bar() } }
                }
            }
        }

    BoxWithConstraints {
        val fold = pageFold(maxWidth)
        val asideBeside = supportingPaneBeside(maxWidth, panesTouch = true)
        val barAfterFold = introNote != null && aside != null && fold != null && asideBeside

        TaskScaffold(
            onClose = onClose,
            modifier = modifier,
            title = title,
            actions = { TaskBlockMenu(blockSkip) },
            exitConfirmation = exitConfirmation,
            bottomBar = bar.takeUnless { barAfterFold },
            note = note,
            aside =
                aside?.let { panel ->
                    TaskAside(footer = bar.takeIf { barAfterFold }) {
                        panel()
                        if (barAfterFold) introNote(Modifier)
                    }
                },
            lonePage = lonePage,
        ) { padding ->
            val beside = taskAsideBeside()
            Column(Modifier.fillMaxSize().padding(padding), horizontalAlignment = Alignment.CenterHorizontally) {
                header?.invoke()
                Box(Modifier.weight(1f)) {
                    LazyColumn(
                        state = listState,
                        modifier = listModifier.fillMaxSize(),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        contentPadding = PaddingValues(top = if (header == null) 8.dp else 20.dp, bottom = 24.dp),
                        verticalArrangement =
                            if (centered) Arrangement.spacedBy(20.dp, Alignment.CenterVertically) else Arrangement.spacedBy(20.dp),
                    ) {
                        content(beside)
                        if (introNote != null && !barAfterFold) item(key = "notice") { introNote(Modifier.callItem()) }
                    }
                    floating?.invoke(this)
                }
            }
        }
    }
}

@Composable
internal fun CallTitle(text: String) {
    Text(text, maxLines = 1, overflow = TextOverflow.Ellipsis)
}

/** Whether the bar is as wide as main's `lg` for a task, off a book's page, where its main action keeps its own width. */
internal val LocalWideBar = staticCompositionLocalOf { false }

/** A bar's main action: the bar's width on a phone and on a book's page, its own at the bar's end on wide windows. */
@Composable
internal fun Modifier.barAction(): Modifier = if (LocalWideBar.current) this else fillMaxWidth()

/** One item of a call's column, at its reading width. */
internal fun Modifier.callItem(): Modifier = widthIn(max = CALL_COLUMN).fillMaxWidth().padding(horizontal = CALL_ITEM_MARGIN)

@Composable
internal fun conversationTitle(conversation: LanguageConversation): String =
    callTitle(
        conversation.exam,
        conversation.examTask,
        conversation.kind == LanguageConversation.Kind.CHECKPOINT,
        conversation.challenge == LanguageConversation.Challenge.WEEKLY,
    )

@Composable
internal fun conversationTitle(intro: LanguageConversationIntro): String =
    callTitle(
        intro.exam,
        intro.examTask,
        intro.kind == LanguageConversationIntro.Kind.CHECKPOINT,
        intro.challenge == LanguageConversationIntro.Challenge.WEEKLY,
    )

@Composable
internal fun checkpointCallTitle(challenge: LanguageCheckpointCallPreparing.Challenge): String =
    callTitle(exam = null, examTask = null, checkpoint = true, weekly = challenge == LanguageCheckpointCallPreparing.Challenge.WEEKLY)

@Composable
private fun callTitle(
    exam: SpeakingMockExam?,
    examTask: ExamSpeakingTask?,
    checkpoint: Boolean,
    weekly: Boolean,
): String =
    when {
        exam == SpeakingMockExam.IELTS -> stringResource(R.string.conversation_ielts_mock)
        exam == SpeakingMockExam.TOEFL -> stringResource(R.string.conversation_toefl_mock)
        examTask != null -> examTask.title
        weekly -> stringResource(R.string.conversation_weekly)
        checkpoint -> stringResource(R.string.conversation_unit_challenge)
        else -> stringResource(R.string.conversation_practice_call)
    }

/** [template] read aloud with [text] in [language], as TalkBack reads a line of the call. */
internal fun spokenAs(
    template: String,
    text: String,
    language: String,
) = withWords(template, inLanguage(text, language))

/** Words in the language the learner studies, so TalkBack reads them in that language. */
internal fun inLanguage(
    text: String,
    language: String,
) = buildAnnotatedString { withStyle(SpanStyle(localeList = LocaleList(language))) { append(text) } }

@Composable
internal fun CharacterRow(
    name: String,
    detail: String,
    modifier: Modifier = Modifier,
) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        CharacterAvatar(name)
        Text(
            buildAnnotatedString {
                withStyle(SpanStyle(color = MaterialTheme.colorScheme.onSurface)) { append(name) }
                append(FACT_SEPARATOR)
                append(detail)
            },
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

/** The character's initial in a circle; [talking] rings it. */
@Composable
internal fun CharacterAvatar(
    name: String,
    talking: Boolean = false,
) {
    Surface(
        shape = CircleShape,
        color = MaterialTheme.colorScheme.secondaryContainer,
        border = BorderStroke(2.dp, if (talking) MaterialTheme.colorScheme.outline else MaterialTheme.colorScheme.secondaryContainer),
        modifier = Modifier.clearAndSetSemantics {},
    ) {
        Box(Modifier.size(markSide()), contentAlignment = Alignment.Center) {
            Text(name.trim().take(1).uppercase(), style = MaterialTheme.typography.titleSmall, textAlign = TextAlign.Center)
        }
    }
}

/** The side of every round mark on a call, so the avatar and the turn row's discs stay one size at any text size. */
@Composable
internal fun markSide(): Dp =
    with(LocalDensity.current) {
        maxOf(
            MARK_MIN,
            MaterialTheme.typography.titleSmall.lineHeight
                .toDp() + 16.dp,
        )
    }

/** A call's goals, met or not, in the call's language; [describe] says how, on the intro. */
@Composable
internal fun Checklist(
    objectives: List<LanguageConversationIntroObjectivesInner>,
    language: String,
    met: (String) -> Boolean,
    modifier: Modifier = Modifier,
    describe: Boolean = false,
) {
    Column(modifier) {
        objectives.forEachIndexed { index, objective ->
            if (index > 0) HorizontalDivider()
            ChecklistRow(
                label = inLanguage(objective.label, language),
                done = met(objective.label),
                description = objective.description.takeIf { describe },
            )
        }
    }
}

@Composable
fun ChecklistRow(
    label: AnnotatedString,
    done: Boolean,
    modifier: Modifier = Modifier,
    description: String? = null,
) {
    val state = stringResource(if (done) R.string.conversation_goal_done else R.string.conversation_goal_not_yet)
    MarkedLine(
        firstLine = MaterialTheme.typography.bodyMedium,
        mark = { StatusMark(if (done) MarkStatus.Done else MarkStatus.Todo) },
        modifier = modifier.fillMaxWidth().padding(vertical = 10.dp).semantics(mergeDescendants = true) { stateDescription = state },
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(label, style = MaterialTheme.typography.bodyMedium)
            description?.let {
                Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

@Composable
internal fun SectionTitle(
    text: String,
    modifier: Modifier = Modifier,
    trailing: String? = null,
) {
    com.zoonk.android.ui.components
        .SectionHeader(text, modifier = modifier, detail = trailing)
}

/** Main's `CallNote` and `MicNote`: a small line with its icon. */
@Composable
internal fun CallNote(
    text: String,
    @DrawableRes icon: Int,
    modifier: Modifier = Modifier,
    announce: Boolean = false,
) {
    Row(
        modifier.semantics(mergeDescendants = true) { if (announce) liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(
            painterResource(icon),
            contentDescription = null,
            modifier = Modifier.size(18.dp),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
    }
}

/**
 * A call that can't go on: what happened, as a headline and a line. A headline that goes while the
 * screen shows (a limit's day came) leaves its room, so the words under it stay where they were.
 */
@Composable
internal fun CallOffMessage(
    title: String?,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(modifier.padding(vertical = 24.dp).semantics { liveRegion = LiveRegionMode.Polite }) {
        HeldSlot(gated = title != null) {
            title?.let {
                Text(it, Modifier.padding(bottom = 8.dp).semantics { heading() }, style = MaterialTheme.typography.headlineSmall)
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp), content = content)
    }
}
