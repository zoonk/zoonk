package com.zoonk.android.feature.conversation

import android.animation.ValueAnimator
import android.icu.text.Transliterator
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.annotation.DrawableRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.animateScrollBy
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.FilledTonalIconToggleButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SmallFloatingActionButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.keepScreenOn
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.livecall.EndingReason
import com.zoonk.android.feature.livecall.LiveCallPhase
import com.zoonk.android.feature.livecall.LiveCallState
import com.zoonk.android.feature.player.LessonTitle
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ICON_BUTTON_SHAPE
import com.zoonk.android.ui.components.LearnerBubble
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.ObserveEdits
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.PageSection
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.format.WORDS_MARK
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatClock
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.richtext.inLanguage
import com.zoonk.android.ui.scaffold.TaskExitConfirmation
import com.zoonk.android.ui.scaffold.taskAsideBeside
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LanguageConversation
import com.zoonk.api.models.LanguageConversationObjectivesInner
import com.zoonk.api.models.LanguageConversationTurn.Speaker
import com.zoonk.api.models.ReadingScript
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch

/** What the learner can do during the call. */
internal class LiveCallActions(
    val onEnd: () -> Unit,
    val onMute: () -> Unit,
    val onSend: (String) -> Unit,
    val onTyping: () -> Unit,
)

/** A call that ended, while what it saves is written: its status takes the controls' place. */
internal class EndedCall(
    val save: CallSave,
    val grading: Boolean,
    val onRetry: () -> Unit,
    val onClose: () -> Unit,
)

/**
 * Main's live call: who's talking over the transcript, which follows the newest words;
 * the bar under it says whose turn it is, takes typed replies and holds Help, Mute and End. Back and
 * the close action ask before ending a live call or a dropped one ringing again, which End does at once;
 * while a first call rings, they go back to the intro as End does. Once it ends the transcript stays, and
 * the bar says how its save goes.
 */
@Composable
internal fun ConversationLive(
    conversation: LanguageConversation,
    call: LiveCallState,
    continuing: Boolean,
    actions: LiveCallActions,
    speech: SpeechPlayer,
    ended: EndedCall? = null,
) {
    val listState = rememberLazyListState()
    val examTask = conversation.examTask
    val objectives = conversation.objectives
    var phrasesOpen by rememberSaveable { mutableStateOf(false) }
    val character = conversation.character

    val asksFirst = ended == null && !ringsFirst(call.phase, continuing)
    BackHandler(enabled = !asksFirst && ended == null, onBack = actions.onEnd)
    val endFirst =
        if (asksFirst) {
            TaskExitConfirmation(
                title = stringResource(R.string.conversation_end_title),
                description = stringResource(R.string.conversation_end_description),
                confirm = stringResource(R.string.conversation_end_call),
                cancel = stringResource(R.string.conversation_keep_talking),
            )
        } else {
            null
        }

    val said = call.transcript.size to call.transcript.lastOrNull()?.text
    // The learner starts and stops following the newest words by scrolling, drags and flings alike;
    // the app's own scrolling never passes through nested scrolling, and words arriving never change
    // it, however far a growing turn reaches past the view.
    var following by rememberSaveable { mutableStateOf(true) }
    val scrolled =
        remember(listState) {
            object : NestedScrollConnection {
                override fun onPostScroll(
                    consumed: Offset,
                    available: Offset,
                    source: NestedScrollSource,
                ): Offset {
                    following = listState.isNearEnd()
                    return Offset.Zero
                }
            }
        }
    val scope = rememberCoroutineScope()
    LaunchedEffect(said) { if (following) listState.scrollToEnd(animate = ValueAnimator.areAnimatorsEnabled()) }
    // The keyboard opening shrinks the list: the line being answered stays in view.
    LaunchedEffect(listState) {
        snapshotFlow { listState.layoutInfo.viewportSize }.drop(1).collect { if (following) listState.scrollToEnd(animate = false) }
    }

    val transcript = Modifier.nestedScroll(scrolled)
    CallFrame(
        title = { LessonTitle(conversation.title) },
        onClose = ended?.onClose ?: actions.onEnd,
        listState = listState,
        exitConfirmation = endFirst,
        lonePage = objectives == null,
        header =
            objectives?.let { parts ->
                {
                    if (ended == null) CallClock(call, conversation.talkSeconds)
                    if (examTask == null && !taskAsideBeside()) {
                        LiveGoals(conversation, call, parts)
                    }
                }
            },
        floating = {
            if (!following) {
                ScrollToLatest {
                    following = true
                    scope.launch { listState.scrollToEnd(animate = ValueAnimator.areAnimatorsEnabled()) }
                }
            }
        },
        listModifier = if (call.phase == LiveCallPhase.Live) transcript.keepScreenOn() else transcript,
        bottomBar = {
            if (ended != null) {
                EndedStatus(ended)
            } else {
                LiveBar(conversation, call, actions, speech, phrasesOpen, onHelp = { phrasesOpen = it })
            }
        },
        aside =
            objectives?.let { parts ->
                {
                    if (examTask == null) {
                        MockParts(conversation, call, parts)
                    } else {
                        SpeakingCardView(examTask.card, conversation.targetLanguage, compact = true)
                    }
                    if (phrasesOpen) Phrases(conversation, speech)
                }
            },
    ) { beside ->
        if (!beside && examTask != null) {
            item(key = "card") { SpeakingCardView(examTask.card, conversation.targetLanguage, Modifier.callItem(), compact = true) }
        }
        item(key = "character") {
            val detail =
                if (examTask != null) {
                    taskRoleNoun(examTask.task.role)
                } else {
                    stringResource(R.string.conversation_character_detail, character.role, character.place)
                }
            CharacterRow(character.name, detail, Modifier.callItem()) {
                CharacterAvatar(character.name, talking = call.characterTalking)
            }
        }
        call.transcript.forEachIndexed { index, turn ->
            item(key = "turn-$index", contentType = turn.speaker) {
                Turn(turn.speaker, turn.text, conversation, Modifier.callItem())
            }
        }
    }
}

@Composable
private fun PartCount(
    objectives: List<LanguageConversationObjectivesInner>,
    call: LiveCallState,
) {
    val locale = currentLocale()
    val met = formatNumber(objectives.count { it.label in call.metLabels }.toDouble(), locale)
    val count = formatNumber(objectives.size.toDouble(), locale)
    val description = stringResource(R.string.conversation_goals_met, met, count)
    Text(
        "$met/$count",
        Modifier.clearAndSetSemantics { contentDescription = description },
        style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun LiveGoals(
    conversation: LanguageConversation,
    call: LiveCallState,
    objectives: List<LanguageConversationObjectivesInner>,
) {
    var open by rememberSaveable { mutableStateOf(false) }
    ListRow(
        headline = { Text(stringResource(R.string.conversation_goals)) },
        leading = { MarkIcon(R.drawable.ic_target) },
        meta = { PartCount(objectives, call) },
        onClick = { open = true },
    )
    if (open) {
        ModalBottomSheet(onDismissRequest = { open = false }) {
            Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 24.dp, vertical = 16.dp)) {
                MockParts(conversation, call, objectives)
            }
        }
    }
}

@Composable
private fun MockParts(
    conversation: LanguageConversation,
    call: LiveCallState,
    objectives: List<LanguageConversationObjectivesInner>,
) {
    PageSection(stringResource(R.string.conversation_goals), trailing = { PartCount(objectives, call) }) {
        Checklist(objectives, conversation.targetLanguage, met = { it in call.metLabels })
    }
}

@Composable
private fun CallClock(
    call: LiveCallState,
    talkSeconds: Long,
) {
    val started = call.elapsedSeconds > 0 || (call.phase != LiveCallPhase.Connecting && call.phase != LiveCallPhase.Idle)
    if (!started) return
    val remaining = (talkSeconds - call.elapsedSeconds).coerceAtLeast(0)
    val share = if (talkSeconds > 0) remaining.toFloat() / talkSeconds else 0f
    Column(
        Modifier.callItem().padding(top = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val live = call.phase == LiveCallPhase.Live
            Box(
                Modifier
                    .size(8.dp)
                    .background(if (live) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.outlineVariant, CircleShape),
            )
            Text(
                stringResource(R.string.conversation_left, formatClock(remaining * 1000)),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.labelMedium.withTabularFigures(),
            )
        }
        Meter(share.coerceIn(0f, 1f), contentDescription = stringResource(R.string.conversation_call_time))
    }
}

@Composable
private fun BoxScope.ScrollToLatest(onClick: () -> Unit) {
    val label = stringResource(R.string.conversation_scroll_to_latest)
    SmallFloatingActionButton(
        onClick = onClick,
        modifier = Modifier.align(Alignment.BottomCenter).padding(bottom = 16.dp),
        containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
        contentColor = MaterialTheme.colorScheme.onSurface,
    ) {
        Icon(painterResource(R.drawable.ic_arrow_downward), contentDescription = label)
    }
}

@Composable
private fun Turn(
    speaker: Speaker,
    text: String,
    conversation: LanguageConversation,
    modifier: Modifier = Modifier,
) {
    if (speaker == Speaker.LEARNER) {
        val heard = remember(text) { conversation.inReadingScript(text) }
        val words = inLanguage(heard, conversation.targetLanguage)
        val said = spokenAs(stringResource(R.string.conversation_you_said, WORDS_MARK), heard, conversation.targetLanguage)
        Box(modifier, contentAlignment = Alignment.CenterEnd) {
            LearnerBubble(Modifier.fillMaxWidth(BUBBLE_SHARE).wrapContentWidth(Alignment.End).clearAndSetSemantics { this.text = said }) {
                ReadingText(words, style = MaterialTheme.zoonkType.message)
            }
        }
    } else {
        val words = inLanguage(text, conversation.targetLanguage)
        val said =
            spokenAs(
                stringResource(R.string.conversation_character_said, conversation.character.name, WORDS_MARK),
                text,
                conversation.targetLanguage,
            )
        Box(modifier, contentAlignment = Alignment.CenterStart) {
            Text(
                words,
                Modifier.fillMaxWidth(BUBBLE_SHARE).clearAndSetSemantics { this.text = said },
                style = MaterialTheme.typography.bodyLarge,
            )
        }
    }
}

@Composable
private fun Phrases(
    conversation: LanguageConversation,
    speech: SpeechPlayer,
    modifier: Modifier = Modifier,
) {
    val title = if (conversation.hints.size == 1) R.string.conversation_phrase else R.string.conversation_phrases
    PageSection(stringResource(title), modifier) {
        conversation.hints.forEachIndexed { index, hint ->
            if (index > 0) HorizontalDivider()
            Row(
                Modifier.padding(vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Column(Modifier.weight(1f)) {
                    Text(inLanguage(hint, conversation.targetLanguage), style = MaterialTheme.typography.bodyLarge)
                    conversation.hintMeanings?.getOrNull(index)?.takeIf { it.isNotBlank() }?.let {
                        Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                SpeakButton(speech, conversation.targetLanguage, hint, personal = true)
            }
        }
    }
}

/** Beside an aside, Help's phrases join it; on a phone they open in a sheet, so the transcript keeps its place. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun LiveBar(
    conversation: LanguageConversation,
    call: LiveCallState,
    actions: LiveCallActions,
    speech: SpeechPlayer,
    phrasesOpen: Boolean,
    onHelp: (Boolean) -> Unit,
) {
    val beside = taskAsideBeside()
    val parts = conversation.objectives.takeIf { conversation.examTask == null }.orEmpty()
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        CallTurn(call, conversation.character.name, parts)
        TypedReply(call.isOpen, actions.onSend, actions.onTyping, focusOnStart = call.micBlocked, language = conversation.targetLanguage)
        CallControls(
            call,
            actions,
            onHelp = { onHelp(true) },
        )
    }
    if (phrasesOpen && !beside) {
        ModalBottomSheet(onDismissRequest = { onHelp(false) }) {
            Phrases(conversation, speech, Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 24.dp, vertical = 16.dp))
        }
    }
}

private enum class TurnState { Calling, Reconnecting, Goodbye, Character, Muted, Typed, Listening, Yours, Ended }

/**
 * Main's turn row: whose turn it is, and what to do. It's read when TalkBack reaches it; only the
 * wrap-up line, reconnecting and the end announce themselves, since every other change is already heard.
 */
@Composable
internal fun CallTurn(
    call: LiveCallState,
    name: String,
    parts: List<LanguageConversationObjectivesInner>,
) {
    val state =
        when {
            call.phase == LiveCallPhase.Ended -> TurnState.Ended

            // The intro says the character answers first: until it does, the call is still ringing.
            call.phase != LiveCallPhase.Live || !call.answered -> if (call.reconnecting) TurnState.Reconnecting else TurnState.Calling

            call.sayingGoodbye -> TurnState.Goodbye

            call.characterTalking -> TurnState.Character

            call.muted -> TurnState.Muted

            call.micBlocked -> TurnState.Typed

            call.learnerSpeaking -> TurnState.Listening

            else -> TurnState.Yours
        }
    val wrapUp = wrapUpLine(call, name)
    val firstTurn = call.transcript.none { it.speaker == Speaker.LEARNER }
    val title =
        when (state) {
            TurnState.Calling -> stringResource(R.string.conversation_calling, name)
            TurnState.Reconnecting -> stringResource(R.string.conversation_reconnecting)
            TurnState.Goodbye -> stringResource(R.string.conversation_saying_goodbye, name)
            TurnState.Character -> stringResource(R.string.conversation_talking, name)
            TurnState.Muted -> stringResource(R.string.conversation_muted)
            TurnState.Typed, TurnState.Yours -> stringResource(R.string.conversation_your_turn)
            TurnState.Listening -> stringResource(R.string.conversation_listening)
            TurnState.Ended -> stringResource(R.string.conversation_call_ended)
        }
    val detail =
        when (state) {
            TurnState.Calling -> stringResource(R.string.conversation_answers_first, name)
            TurnState.Reconnecting, TurnState.Goodbye, TurnState.Ended -> null
            TurnState.Character -> wrapUp ?: stringResource(R.string.conversation_listen_then_answer).takeIf { firstTurn }
            TurnState.Muted -> wrapUp ?: stringResource(R.string.conversation_muted_detail)
            TurnState.Typed -> wrapUp ?: stringResource(R.string.conversation_type_below)
            TurnState.Listening -> wrapUp
            TurnState.Yours -> wrapUp ?: yourTurnDetail(call, name, parts.firstOrNull { it.label !in call.metLabels }?.description)
        }

    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        TurnMark(state, name)
        Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
            Column {
                Text(
                    title,
                    Modifier.semantics {
                        if (state == TurnState.Reconnecting || state == TurnState.Ended) {
                            liveRegion = LiveRegionMode.Polite
                        }
                    },
                    style = MaterialTheme.typography.titleSmall,
                )
                if (detail != null) {
                    Text(
                        detail,
                        Modifier.semantics {
                            if (detail ==
                                wrapUp
                            ) {
                                liveRegion = LiveRegionMode.Polite
                            }
                        },
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }
            // Every hint this call can show is laid out unseen, so the row keeps the tallest one's height and the bar never moves.
            Column(Modifier.reservesRoom()) {
                Text(title, style = MaterialTheme.typography.titleSmall)
                Box {
                    turnDetails(name, parts).forEach {
                        Text(it, style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
        }
    }
}

/** Every line the turn row can show under its title, for [name]'s call with [parts]. */
@Composable
private fun turnDetails(
    name: String,
    parts: List<LanguageConversationObjectivesInner>,
): List<String> =
    listOf(
        stringResource(R.string.conversation_answers_first, name),
        stringResource(R.string.conversation_listen_then_answer),
        stringResource(R.string.conversation_muted_detail),
        stringResource(R.string.conversation_type_below),
        stringResource(R.string.conversation_take_your_time),
        stringResource(R.string.conversation_answer_out_loud, name),
        stringResource(R.string.conversation_wrap_up_time, name),
    ) +
        if (parts.isEmpty()) {
            emptyList()
        } else {
            listOf(stringResource(R.string.conversation_wrap_up_done, name)) +
                parts.map { stringResource(R.string.conversation_tip, it.description) }
        }

@Composable
private fun yourTurnDetail(
    call: LiveCallState,
    name: String,
    nextGoal: String?,
): String? =
    when {
        call.quietHint -> stringResource(R.string.conversation_take_your_time)
        !call.learnerSpoke -> stringResource(R.string.conversation_answer_out_loud, name)
        nextGoal != null -> stringResource(R.string.conversation_tip, nextGoal)
        else -> null
    }

/** From the talk time, or once every goal is met, until the goodbye: the character says goodbye after the learner's answer. */
@Composable
private fun wrapUpLine(
    call: LiveCallState,
    name: String,
): String? =
    when (call.ending) {
        EndingReason.Time -> {
            stringResource(R.string.conversation_wrap_up_time, name)
        }

        EndingReason.Done -> {
            stringResource(R.string.conversation_wrap_up_done, name)
        }

        EndingReason.Goodbye, EndingReason.Quiet, null -> {
            null
        }
    }

/** The turn row's mark: the character's avatar with its talking ring, the learner's microphone, or the phone while it calls. */
@Composable
private fun TurnMark(
    state: TurnState,
    name: String,
) {
    when (state) {
        TurnState.Calling, TurnState.Reconnecting -> {
            Box(contentAlignment = Alignment.Center) {
                MarkDisc(R.drawable.ic_call, MaterialTheme.colorScheme.surfaceContainerHigh)
                if (ValueAnimator.areAnimatorsEnabled()) {
                    CircularProgressIndicator(Modifier.size(markSide()), strokeWidth = 2.dp)
                }
            }
        }

        TurnState.Goodbye, TurnState.Character -> {
            CharacterAvatar(name, talking = true)
        }

        TurnState.Muted -> {
            MarkDisc(R.drawable.ic_mic_off, MaterialTheme.colorScheme.surfaceContainerHigh)
        }

        TurnState.Ended -> {
            MarkDisc(R.drawable.ic_call_end, MaterialTheme.colorScheme.surfaceContainerHigh)
        }

        TurnState.Typed -> {
            MarkDisc(R.drawable.ic_keyboard, MaterialTheme.colorScheme.surfaceContainerHigh)
        }

        TurnState.Listening -> {
            MarkDisc(
                R.drawable.ic_mic,
                MaterialTheme.colorScheme.surfaceContainerHigh,
                ring = BorderStroke(2.dp, MaterialTheme.colorScheme.primary.copy(alpha = HEARD_RING_ALPHA)),
            )
        }

        TurnState.Yours -> {
            MarkDisc(R.drawable.ic_mic, MaterialTheme.colorScheme.primary, MaterialTheme.colorScheme.onPrimary)
        }
    }
}

@Composable
internal fun MarkDisc(
    @DrawableRes icon: Int,
    color: Color,
    contentColor: Color = MaterialTheme.colorScheme.onSurface,
    ring: BorderStroke? = null,
) {
    val side = markSide()
    Surface(shape = CircleShape, color = color, contentColor = contentColor, border = ring, modifier = Modifier.size(side)) {
        Box(contentAlignment = Alignment.Center) {
            Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(side / 2))
        }
    }
}

/** On a call made by typing, the field is where the learner goes next, so it takes focus when the call opens. */
@Composable
private fun TypedReply(
    canSend: Boolean,
    onSend: (String) -> Unit,
    onTyping: () -> Unit,
    focusOnStart: Boolean,
    language: String,
) {
    val field = remember { FocusRequester() }
    LaunchedEffect(Unit) { if (focusOnStart) field.requestFocus() }
    val input = rememberTextFieldState()
    // Clearing a sent reply isn't the learner typing; the next reply's first letters, seen before the clear, are.
    var sent by remember { mutableStateOf(false) }
    input.ObserveEdits { text ->
        val clearing = sent && text.isEmpty()
        sent = false
        if (!clearing) onTyping()
    }
    val send = {
        val text = input.text.toString()
        if (text.isNotBlank()) {
            onSend(text)
            sent = true
            input.clearText()
        }
    }
    val label = stringResource(R.string.conversation_type_reply)
    OutlinedTextField(
        state = input,
        modifier = Modifier.fillMaxWidth().focusRequester(field).semantics { contentDescription = label },
        enabled = canSend,
        placeholder = { Text(stringResource(R.string.conversation_type_reply_hint)) },
        trailingIcon = {
            IconButton(onClick = send, enabled = canSend && input.text.isNotBlank()) {
                Icon(painterResource(R.drawable.ic_send), contentDescription = stringResource(R.string.conversation_send))
            }
        },
        lineLimits = TextFieldLineLimits.SingleLine,
        // A keyboard in another language rewrites right words; one the learner has in this language opens instead.
        keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, imeAction = ImeAction.Send, hintLocales = LocaleList(language)),
        onKeyboardAction = { send() },
    )
}

@Composable
private fun CallControls(
    call: LiveCallState,
    actions: LiveCallActions,
    onHelp: () -> Unit,
) {
    val glyph = Modifier.size((24.dp * glyphScale()).coerceAtMost(36.dp))
    val canMute = call.phase == LiveCallPhase.Live && !call.micBlocked
    val off = call.micBlocked || call.muted
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Control(R.string.conversation_help, Modifier.weight(1f)) { label ->
            FilledTonalIconButton(onClick = onHelp, modifier = Modifier.size(CONTROL_SIZE), shape = ICON_BUTTON_SHAPE) {
                Icon(painterResource(R.drawable.ic_help), contentDescription = label, modifier = glyph)
            }
        }
        Control(R.string.conversation_mute, Modifier.weight(1f), enabled = canMute) { label ->
            FilledTonalIconToggleButton(
                checked = call.muted,
                onCheckedChange = { actions.onMute() },
                enabled = canMute,
                modifier = Modifier.size(CONTROL_SIZE),
                shape = ICON_BUTTON_SHAPE,
                colors = muteColors(),
            ) {
                Icon(painterResource(if (off) R.drawable.ic_mic_off else R.drawable.ic_mic), contentDescription = label, modifier = glyph)
            }
        }
        val ringing = call.phase == LiveCallPhase.Connecting && !call.reconnecting
        Control(if (ringing) R.string.conversation_cancel else R.string.conversation_end, Modifier.weight(1f)) { label ->
            FilledIconButton(
                onClick = actions.onEnd,
                modifier = Modifier.size(CONTROL_SIZE),
                shape = ICON_BUTTON_SHAPE,
                colors =
                    IconButtonDefaults.filledIconButtonColors(
                        containerColor = MaterialTheme.colorScheme.errorContainer,
                        contentColor = MaterialTheme.colorScheme.onErrorContainer,
                    ),
            ) {
                Icon(painterResource(R.drawable.ic_call_end), contentDescription = label, modifier = glyph)
            }
        }
    }
}

/** Muted reads as a pick: the ink fill, not a lighter tonal one. */
@Composable
internal fun muteColors() =
    IconButtonDefaults.filledTonalIconToggleButtonColors(
        disabledContainerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
        disabledContentColor = MaterialTheme.colorScheme.onSurfaceVariant,
        checkedContainerColor = MaterialTheme.colorScheme.primary,
        checkedContentColor = MaterialTheme.colorScheme.onPrimary,
    )

/** A call control as phones show them: the button, its name under it, muted with it while it can't be used. */
@Composable
private fun Control(
    label: Int,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    button: @Composable (label: String) -> Unit,
) {
    val name = stringResource(label)
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        button(name)
        Text(
            name,
            Modifier.clearAndSetSemantics {},
            color = if (enabled) Color.Unspecified else MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.labelMedium,
            textAlign = TextAlign.Center,
        )
    }
}

/** A call's feedback takes a few seconds, an exam's grade about half a minute. */
@Composable
@Suppress("MainActionInPage") // Drawn where the call's controls were, at the bottom.
private fun EndedStatus(ended: EndedCall) {
    if (ended.save == CallSave.Saving) {
        val slow by produceState(false) {
            delay(if (ended.grading) SLOW_GRADE_MS else SLOW_FEEDBACK_MS)
            value = true
        }
        val line =
            when {
                ended.grading && slow -> R.string.conversation_rating_slow
                ended.grading -> R.string.conversation_rating
                slow -> R.string.conversation_writing_feedback_slow
                else -> R.string.conversation_writing_feedback
            }
        Row(
            Modifier.fillMaxWidth().semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(stringResource(R.string.conversation_call_ended), style = MaterialTheme.typography.titleSmall)
                Text(stringResource(line), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
            }
        }
        return
    }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(
            stringResource(R.string.conversation_save_failed),
            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            style = MaterialTheme.typography.bodyLarge,
        )
        Button(onClick = ended.onRetry, modifier = Modifier.barAction()) { Text(stringResource(R.string.conversation_try_again)) }
    }
}

/**
 * Within a few items and a little scrolling of the end, as the newest words arrive; further up,
 * even inside a long last turn, the learner is reading earlier words.
 */
private fun LazyListState.isNearEnd(): Boolean {
    val info = layoutInfo
    val last = info.visibleItemsInfo.lastOrNull() ?: return true
    if (last.index < info.totalItemsCount - TRANSCRIPT_TAIL) return false
    return last.offset + last.size - info.viewportEndOffset <= info.viewportSize.height / FOLLOW_SLACK
}

private suspend fun LazyListState.scrollToEnd(animate: Boolean) {
    val total = layoutInfo.totalItemsCount
    if (total == 0) return
    if ((layoutInfo.visibleItemsInfo.lastOrNull()?.index ?: -1) < total - 1) {
        if (animate) animateScrollToItem(total - 1) else scrollToItem(total - 1)
    }
    // The newest turn can be taller than the view: what's left of it comes into view too.
    val info = layoutInfo
    val last = info.visibleItemsInfo.lastOrNull() ?: return
    val rest = (last.offset + last.size + info.afterContentPadding - info.viewportEndOffset).toFloat()
    if (rest <= 0f) return
    if (animate) animateScrollBy(rest) else scrollBy(rest)
}

private const val BUBBLE_SHARE = 0.8f
internal val CONTROL_SIZE = 56.dp
private const val HEARD_RING_ALPHA = 0.4f
private const val TRANSCRIPT_TAIL = 3

/** A quarter of the view below its end still follows: a fragment or two grows the newest turn by about a line. */
private const val FOLLOW_SLACK = 4
private const val SLOW_FEEDBACK_MS = 20_000L
private const val SLOW_GRADE_MS = 45_000L

/**
 * The words a call hears come in the script its transcriber writes: Cyrillic for Serbian, which most learners read in Latin
 * letters. Android has had the letters' own rules since version 10.
 */
private fun LanguageConversation.inReadingScript(text: String): String =
    if (readingScript == ReadingScript.LATN && targetLanguage.startsWith("sr") && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        Transliterator.getInstance("Serbian-Latin/BGN").transliterate(text)
    } else {
        text
    }
