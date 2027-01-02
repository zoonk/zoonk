package com.zoonk.schools.family

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.data.MutationResult
import com.zoonk.android.feature.audio.AudioOutput
import com.zoonk.android.feature.audio.VoiceRecorder
import com.zoonk.android.feature.audio.rememberRecordTap
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.FilledIconButton
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.languageName
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AnswerChoice
import com.zoonk.schools.api.models.SeeMessageOutput
import com.zoonk.schools.data.FamilyMessages
import com.zoonk.schools.files.AddFile
import com.zoonk.schools.files.rememberFilePicker
import com.zoonk.schools.ui.PersonFace
import com.zoonk.schools.ui.SchoolCrest
import com.zoonk.schools.ui.ShownSchool
import com.zoonk.schools.ui.initialsOf
import com.zoonk.schools.ui.isWideCover
import com.zoonk.schools.ui.showSchoolMoment
import com.zoonk.schools.ui.writtenIn
import java.util.UUID
import kotlin.time.toJavaInstant
import com.zoonk.android.R as ZoonkR

private const val MAX_WORDS = 2000
private const val MOST_LINES = 8

/** What only says that something is there to read. */
private val OPENS_THEIR_PAGE = setOf(SeeMessageOutput.Kind.REPORT, SeeMessageOutput.Kind.YEAR)

/** Kinds that take words back. What only tells something, or books a time, has its own way to answer. */
private val TAKES_WORDS =
    setOf(
        SeeMessageOutput.Kind.ABSENCE,
        SeeMessageOutput.Kind.CHOICE,
        SeeMessageOutput.Kind.FILE,
        SeeMessageOutput.Kind.READING_ALOUD,
        SeeMessageOutput.Kind.SIGNATURE,
        SeeMessageOutput.Kind.TELLS,
        SeeMessageOutput.Kind.YES_NO,
    )

/** One message as its person reads it, answers it and hears it, in their own language, which may be one the app doesn't speak. */
@Suppress("MainActionInPage") // The page it tells of, under its words. A message has no one main action.
@Composable
internal fun QuestionView(
    message: SeeMessageOutput,
    messages: FamilyMessages,
    model: AnswerViewModel,
    output: AudioOutput,
    onOpenReport: (childId: UUID) -> Unit,
    underName: Boolean = false,
    onNext: (() -> Unit)? = null,
) {
    val isOver = !message.mayAnswer || (message.kind == SeeMessageOutput.Kind.ABSENCE && message.state == SeeMessageOutput.State.CLOSED)
    val isAlarm = message.state == SeeMessageOutput.State.ALARM

    Column(verticalArrangement = Arrangement.spacedBy(28.dp)) {
        QuestionPanel(message.kind == SeeMessageOutput.Kind.ABSENCE && !isOver, isAlarm) {
            Asked(message, messages, output, isOver, underName)
            if (message.lines.isNotEmpty()) message.lines.forEach { SubjectLine(it.words, message.writtenIn, it.subject, it.subjectKey) }
            message.reportOf?.takeIf { message.kind in OPENS_THEIR_PAGE }?.let { childId ->
                Button(onClick = { onOpenReport(UUID.fromString(childId)) }) { Theirs(message.ours.open, message) }
            }
            if (message.kind != SeeMessageOutput.Kind.MEETING && (message.answer != null || isAlarm)) {
                AfterAnswer(message, isAlarm)
                if (message.answer != null) NextQuestion(onNext)
            }
            if (!isOver) Answers(message, messages, model, onNext)
        }
        if (!isOver && message.kind in TAKES_WORDS) SayMore(message, model)
        model.problem?.let { InlineFailure(stringResource(it.words())) }
        if (model.unsent.isNotEmpty()) {
            OutlinedButton(
                onClick = model::sendAgain,
                enabled = model.busy == null,
                leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_refresh) },
            ) { Text(stringResource(ZoonkR.string.load_failed_try_again)) }
        }
        if (!underName) {
            Text(
                showSchoolMoment(message.sentAt.toJavaInstant(), message.timeZone),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }
        OriginalWords(message)
    }
}

internal fun AnswerProblem.words(): Int =
    when (this) {
        AnswerProblem.NotSent -> R.string.school_messages_failed
        AnswerProblem.FileNotSent -> R.string.school_family_file_not_sent
        AnswerProblem.FileTooBig -> R.string.school_work_too_big
        AnswerProblem.FileUnreadable -> ZoonkR.string.onboarding_attach_unsupported
        AnswerProblem.TimeTaken -> R.string.school_family_meet_taken
        AnswerProblem.MicrophoneOff -> ZoonkR.string.audio_microphone_off_title
    }

/** Our own words in the reader's language. */
@Composable
private fun Theirs(
    words: String,
    message: SeeMessageOutput,
) = Text(words, style = MaterialTheme.typography.titleSmall.writtenIn(message.language))

@Composable
internal fun QuestionPanel(
    needed: Boolean,
    alarm: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    val ground =
        when {
            alarm -> MaterialTheme.zoonk.warning.copy(alpha = 0.36f)
            needed -> MaterialTheme.zoonk.warning.copy(alpha = 0.16f)
            else -> MaterialTheme.colorScheme.tertiary.copy(alpha = 0.14f)
        }
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val margin = pageMargin()
        val surface =
            if (isWideCover()) {
                Modifier.fillMaxWidth().background(ground, RoundedCornerShape(ZoonkRadius.xl)).padding(32.dp)
            } else {
                Modifier
                    .bleed(margin)
                    .fillMaxWidth()
                    .background(ground)
                    .padding(horizontal = margin, vertical = 24.dp)
            }
        Column(surface, Arrangement.spacedBy(16.dp), content = content)
    }
}

@Composable
private fun Asked(
    message: SeeMessageOutput,
    messages: FamilyMessages,
    output: AudioOutput,
    isOver: Boolean,
    underName: Boolean,
) {
    val words = message.words.takeUnless { message.kind == SeeMessageOutput.Kind.REPORT }.orEmpty()
    val short = asksInWords(message.kind.value, words)
    val title = if (short) words else message.title
    val more = if (short) "" else words
    val name = message.sender ?: message.school.name
    val questionTitle: @Composable (Modifier) -> Unit = { modifier ->
        Text(
            title,
            modifier.semantics { heading() },
            style = MaterialTheme.typography.headlineSmall.writtenIn(if (short) message.writtenIn else message.language),
        )
    }
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), if (underName) Alignment.Top else Alignment.CenterVertically) {
        if (underName) {
            questionTitle(Modifier.weight(1f))
        } else {
            val senderId = message.senderId
            if (senderId != null) {
                PersonFace(senderId, initialsOf(name))
            } else {
                SchoolCrest(ShownSchool(name, message.school.color, message.school.crestUrl), size = 40.dp)
            }
            Text(name, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
        }
        val lines = listOfNotNull(name.takeUnless { underName }, title, more) + message.lines.map { it.words }
        ReadAloudButton(
            output,
            message.writtenIn,
            lines + if (isOver) emptyList() else message.choices.map { it.label },
            fetchRecording = { (messages.voice(UUID.fromString(message.id)) as? MutationResult.Done)?.value },
        )
    }
    if (!underName) questionTitle(Modifier.fillMaxWidth())
    if (more.isNotEmpty()) Text(more, Modifier.fillMaxWidth(), style = MaterialTheme.zoonkType.lessonText.writtenIn(message.writtenIn))
}

/** The words as they were written, one tap from their translation. */
@Composable
private fun OriginalWords(message: SeeMessageOutput) {
    val original = message.original
    val locale = currentLocale()
    if (original == null) {
        // Nobody could translate it, so what's shown is already the sender's.
        if (message.writtenIn != message.language) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                val quiet = MaterialTheme.colorScheme.onSurfaceVariant
                Icon(painterResource(ZoonkR.drawable.ic_translate), contentDescription = null, Modifier.size(18.dp), tint = quiet)
                Text(languageName(message.writtenIn, locale), color = quiet, style = MaterialTheme.typography.bodyMedium)
            }
        }
        return
    }
    var isShown by rememberSaveable { mutableStateOf(false) }
    val name = languageName(original.language, locale)
    val asWritten = stringResource(R.string.school_family_as_written)
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        TextButton(
            onClick = { isShown = !isShown },
            modifier =
                Modifier.semantics {
                    contentDescription = "$asWritten, $name"
                    selected = isShown
                },
            edge = ButtonEdge.Start,
            leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_translate) },
        ) { Text(name) }
        if (isShown) {
            OutlinedCard(Modifier.fillMaxWidth()) {
                Text(
                    original.words,
                    Modifier.fillMaxWidth().padding(20.dp),
                    style = MaterialTheme.typography.bodyLarge.writtenIn(original.language),
                )
            }
        }
    }
}

/** What the school does with their answer: it knows, it's looking for their child, or somebody has to read it first. */
@Composable
private fun AfterAnswer(
    message: SeeMessageOutput,
    isAlarm: Boolean,
) {
    val calledBy = message.calledBy
    val papers =
        message.answer
            ?.papers
            .orEmpty()
            .size
    // Words alone may say that nobody knows where the child is, so nothing here says the school does.
    val isToRead = message.state == SeeMessageOutput.State.TO_READ
    val said =
        when {
            isAlarm -> if (calledBy != null) message.ours.calling else message.ours.waitForCall
            isToRead -> message.ours.sent
            else -> message.ours.thanks
        }
    val detail =
        when {
            isAlarm -> calledBy
            isToRead -> message.answer?.words
            else -> null
        }
    Row(Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite }, Arrangement.spacedBy(12.dp)) {
        if (isAlarm) {
            Icon(painterResource(ZoonkR.drawable.ic_call), contentDescription = null, Modifier.size(28.dp))
        } else {
            DoneMark(Modifier.size(28.dp))
        }
        Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
            Text(said, style = MaterialTheme.typography.titleLarge.writtenIn(message.language))
            detail?.let { Text(it, style = MaterialTheme.typography.bodyLarge) }
            if (papers > 0) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(painterResource(ZoonkR.drawable.ic_attach_file), contentDescription = null, Modifier.size(16.dp))
                    Text(papers.toString(), style = MaterialTheme.typography.bodyLarge)
                }
            }
        }
    }
}

@Composable
internal fun NextQuestion(onNext: (() -> Unit)?) {
    if (onNext != null) Button(onClick = onNext) { Text(stringResource(R.string.school_family_next_question)) }
}

@Composable
private fun Answers(
    message: SeeMessageOutput,
    messages: FamilyMessages,
    model: AnswerViewModel,
    onNext: (() -> Unit)?,
) {
    if (message.choices.isNotEmpty()) {
        AnswerButtons(message.choices, message.answer?.choice, message.writtenIn, model.busy, model::choose)
    }
    message.ours.sendPaper?.let { SendPapers(message, model, it) }
    if (message.kind == SeeMessageOutput.Kind.MEETING) MeetingTimes(messages, UUID.fromString(message.id), model, onNext)
}

private const val SHORT_ANSWER = 14

/** One tap answers. Each says all of itself, and the one they gave stays marked. */
@Composable
internal fun AnswerButtons(
    choices: List<AnswerChoice>,
    chosen: String?,
    language: String,
    busy: String?,
    onChoose: (String) -> Unit,
) {
    val fontScale = LocalDensity.current.fontScale
    val pair = choices.size == 2 && choices.all { it.label.length * fontScale <= SHORT_ANSWER }
    val answer: @Composable (AnswerChoice, Modifier) -> Unit = { choice, modifier ->
        val isChosen = choice.key == chosen
        OutlinedButton(
            onClick = { onChoose(choice.key) },
            modifier = modifier.heightIn(min = 64.dp).semantics { selected = isChosen },
            colors = answerColors(),
            border = if (isChosen) BorderStroke(2.dp, MaterialTheme.colorScheme.onSurface) else ButtonDefaults.outlinedButtonBorder(true),
            enabled = busy == null || busy == choice.key,
            busy = busy == choice.key,
            focusableWhenDisabled = true,
            leadingIcon = if (isChosen) ({ ButtonIcon(ZoonkR.drawable.ic_check) }) else null,
        ) {
            Text(choice.label, style = MaterialTheme.typography.titleMedium.writtenIn(language), textAlign = TextAlign.Center)
        }
    }
    if (pair) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            choices.forEach { answer(it, Modifier.weight(1f)) }
        }
    } else {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            choices.forEach { answer(it, Modifier.fillMaxWidth()) }
        }
    }
}

/** Every page of what the school asked for, or of a doctor's note, by this phone's camera, photos or files. */
@Composable
private fun SendPapers(
    message: SeeMessageOutput,
    model: AnswerViewModel,
    label: String,
) {
    val picker = rememberFilePicker(model::sendPapers)
    // What the message is for, and not one more page or something that may come with an answer.
    val isMain = message.kind == SeeMessageOutput.Kind.FILE && message.answer?.papers.isNullOrEmpty()
    val isSending = model.busy == AnswerViewModel.FILE
    val modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp)
    val words: @Composable () -> Unit = {
        Text(label, style = MaterialTheme.typography.titleMedium.writtenIn(message.language))
    }
    val camera: @Composable () -> Unit = { ButtonIcon(ZoonkR.drawable.ic_photo_camera) }
    val isFree = model.busy == null || isSending
    AddFile(picker, Modifier.fillMaxWidth(), takesFiles = true) { open ->
        if (isMain) {
            Button(open, modifier, isFree, busy = isSending, focusableWhenDisabled = true, leadingIcon = camera) { words() }
        } else {
            OutlinedButton(open, modifier, isFree, busy = isSending, focusableWhenDisabled = true, leadingIcon = camera) { words() }
        }
    }
}

/** More than a tap says, written or spoken. A spoken one comes back as words and as the answer it sounded like, to look at first. */
@Composable
private fun SayMore(
    message: SeeMessageOutput,
    model: AnswerViewModel,
) {
    val heard = model.heard
    val meant = message.choices.firstOrNull { it.key == heard?.choice }
    val canSend = model.words.text.isNotBlank() || heard != null

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        meant?.let {
            OutlinedCard {
                Text(
                    it.label,
                    Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                    style = MaterialTheme.typography.titleSmall.writtenIn(message.language),
                )
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
            OutlinedTextField(
                state = model.words,
                modifier = Modifier.weight(1f).semantics { contentDescription = message.ours.write },
                readOnly = model.busy != null,
                textStyle = MaterialTheme.typography.bodyLarge.writtenIn(message.language),
                placeholder = {
                    Text(
                        message.ours.write,
                        Modifier.fillMaxWidth(),
                        style = MaterialTheme.typography.bodyLarge.writtenIn(message.language),
                    )
                },
                maxLength = MAX_WORDS,
                lineLimits = TextFieldLineLimits.MultiLine(maxHeightInLines = MOST_LINES),
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                minHeight = 56.dp,
            )
            if (canSend) {
                FilledIconButton(onClick = model::say, modifier = Modifier.size(56.dp), busy = model.busy == AnswerViewModel.WORDS) {
                    Icon(painterResource(ZoonkR.drawable.ic_send), contentDescription = stringResource(R.string.school_messages_send))
                }
            } else {
                model.recorder?.let { VoiceButton(it, model) }
            }
        }
    }
}

@Composable
private fun VoiceButton(
    recorder: VoiceRecorder,
    model: AnswerViewModel,
) {
    val status by recorder.state.collectAsStateWithLifecycle()
    val record = rememberRecordTap(recorder, onRefused = { model.microphoneRefused() }, record = model::record)
    if (status is VoiceRecorder.Status.Recording) {
        FilledIconButton(onClick = recorder::stop, modifier = Modifier.size(56.dp)) {
            Icon(painterResource(ZoonkR.drawable.ic_stop_filled), contentDescription = stringResource(R.string.school_family_voice_stop))
        }
    } else {
        OutlinedIconButton(
            onClick = record,
            modifier = Modifier.size(56.dp),
            busy = status == VoiceRecorder.Status.Acquiring || model.busy == AnswerViewModel.VOICE,
        ) { Icon(painterResource(ZoonkR.drawable.ic_mic), contentDescription = stringResource(R.string.school_family_voice)) }
    }
}

@Composable
internal fun answerColors() =
    ButtonDefaults.outlinedButtonColors(
        containerColor = MaterialTheme.colorScheme.surface,
        contentColor = MaterialTheme.colorScheme.onSurface,
    )
