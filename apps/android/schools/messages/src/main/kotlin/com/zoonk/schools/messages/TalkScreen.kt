package com.zoonk.schools.messages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.DrawnBox
import com.zoonk.android.ui.components.FilledIconButton
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.sendButtonColors
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.format.languageName
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.schools.R
import com.zoonk.schools.api.models.DeliveryState
import com.zoonk.schools.api.models.ListQuestionsOutputInner
import com.zoonk.schools.api.models.SeeThreadOutput
import com.zoonk.schools.api.models.SeeThreadOutputMessagesInner
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.ui.ColumnList
import com.zoonk.schools.ui.PAGE_WIDTH
import com.zoonk.schools.ui.PersonFace
import com.zoonk.schools.ui.TheirFiles
import com.zoonk.schools.ui.ThingHead
import com.zoonk.schools.ui.showSchoolMoment
import com.zoonk.schools.ui.talkName
import com.zoonk.schools.ui.writtenIn
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.time.toJavaInstant
import com.zoonk.android.R as ZoonkR

private const val MAX_WORDS = 2000
private const val MOST_LINES = 6
private const val RECENT_MESSAGES = 6

/** A question of the school's in a talk, drawn by whoever knows how a family answers one. [hasOwnField] is one that takes words itself. */
class AskedInTalk(
    val asks: (SeeThreadOutputMessagesInner) -> Boolean,
    val hasOwnField: (SeeThreadOutputMessagesInner) -> Boolean,
    val content: @Composable (SeeThreadOutputMessagesInner, onNext: (() -> Unit)?) -> Unit,
)

/** A talk between a family and one of the staff, by any message of it. Reading it here is what marks it as read. */
@Composable
fun TalkScreen(
    app: SchoolsContainer,
    deliveryId: UUID,
    schools: List<WhoAmIOutputSchoolsInner>,
    onBack: () -> Unit,
    onOpen: (String) -> Unit,
    asked: AskedInTalk,
) {
    val store = app.talks
    val resource = store.talk(deliveryId)
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()

    ResourceScaffold(state, onBack, onRetry = { scope.launch { resource.refresh() } }, onGoHome = onBack) { talk ->
        LaunchedEffect(talk.messages) { store.read(talk) }
        Talk(app, deliveryId, talk, schools.firstOrNull { it.id == talk.schoolId }?.name.orEmpty(), onBack, onOpen, asked)
    }
}

@Composable
private fun Talk(
    app: SchoolsContainer,
    deliveryId: UUID,
    talk: SeeThreadOutput,
    schoolName: String,
    onBack: () -> Unit,
    onOpen: (String) -> Unit,
    asked: AskedInTalk,
) {
    val model = viewModel(key = deliveryId.toString()) { TalkViewModel(app.talks, deliveryId, createSavedStateHandle()) }
    val question = talk.messages.firstOrNull { it.deliveryId == deliveryId.toString() && !it.isMine && asked.asks(it) }
    val said = talk.messages.filter { it.id != question?.id }
    val waiting =
        if (talk.isFamily && said.any { !it.isMine && asked.asks(it) }) {
            val day by app.today.family.collectShown()
            day.value
                ?.questions
                .orEmpty()
                .associateBy { it.deliveryId }
        } else {
            emptyMap()
        }
    val next = waiting.keys.firstOrNull { id -> said.any { it.deliveryId == id } }
    val initial = firstShown(said, waiting.keys)
    var first by rememberSaveable(deliveryId) { mutableIntStateOf(initial) }
    LaunchedEffect(initial) { first = minOf(first, initial) }
    // A question has its own place to write, under its answers.
    val canWrite = talk.canWrite && (question == null || !asked.hasOwnField(question))
    val name = talk.other?.name ?: schoolName
    val relation = talk.other?.relation
    val title = if (relation == null) name else talkName(name, talk.children.firstOrNull()?.name, relation)
    val list = rememberLazyListState()

    // The newest is at the end, where they write.
    LaunchedEffect(said.size) { if (question == null && said.isNotEmpty()) list.scrollToItem(list.layoutInfo.totalItemsCount) }

    PageScaffold(
        onBack = onBack,
        title = { Text(title) },
        columnWidth = PAGE_WIDTH,
        bottomBar =
            if (canWrite) {
                { WriteBar(model, name.substringBefore(' ')) }
            } else {
                null
            },
    ) { padding ->
        ColumnList(PAGE_WIDTH, Modifier.padding(padding).consumeWindowInsets(padding).imePadding(), list, gap = 20.dp) {
            item(contentType = "title") {
                val children = formatList(talk.children.map { it.name }, currentLocale()).takeIf { talk.children.isNotEmpty() }
                ThingHead(
                    title,
                    line = listOfNotNull(children, talk.className).factsLine().ifEmpty { null },
                    art = talk.other?.let { other -> { size -> PersonFace(other.id, other.initials, size = size) } },
                )
            }
            if (question != null) {
                item(key = question.id, contentType = "question") {
                    asked.content(question, next?.let { id -> { onOpen(id) } })
                }
            }
            if (first > 0) {
                item(contentType = "earlier") {
                    TextButton(onClick = { first = 0 }, edge = ButtonEdge.Start) {
                        Text(stringResource(R.string.school_messages_earlier, first))
                    }
                }
            }
            items(said.drop(first), key = { it.id }, contentType = { "said" }) {
                Said(app, it, talk.timeZone, waiting[it.deliveryId], onOpen)
            }
            if (!canWrite) item(contentType = "kept") { KeptNotice() }
        }
    }
}

internal fun firstShown(
    messages: List<SeeThreadOutputMessagesInner>,
    waiting: Set<String>,
): Int {
    val left = messages.indexOfFirst { (!it.isMine && !it.isOpened) || it.deliveryId in waiting }
    val last = messages.size - RECENT_MESSAGES
    val first = if (left < 0) last else minOf(left, last)
    return if (first > 1) first else 0
}

@Composable
private fun Said(
    app: SchoolsContainer,
    said: SeeThreadOutputMessagesInner,
    timeZone: String,
    waiting: ListQuestionsOutputInner?,
    onOpen: (String) -> Unit,
) {
    var isOriginal by rememberSaveable(said.id) { mutableStateOf(false) }
    val original = said.original
    val shown = original?.takeIf { isOriginal }
    val words = shown?.words ?: said.words.ifEmpty { said.title }
    val answer = said.answer
    val picked = said.choices.firstOrNull { it.key == answer?.choice }?.label

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Side(isMine = said.isMine) {
            if (words.isNotEmpty()) SaidBubble(words, shown?.language ?: said.language, isMine = said.isMine)
            if (said.hasVoice) SaidAloud(app.sound) { app.talks.voice(UUID.fromString(said.deliveryId)) }
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                if (original != null) {
                    TextButton(
                        onClick = { isOriginal = !isOriginal },
                        size = ButtonSize.Small,
                        leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_translate) },
                    ) { Text(languageName(if (isOriginal) said.language else original.language, currentLocale())) }
                }
                Detail(showSchoolMoment(said.at.toJavaInstant(), timeZone))
                if (said.isMine) Reached(said)
            }
        }
        if (waiting != null) {
            OutlinedButton(onClick = { onOpen(waiting.deliveryId) }) {
                Text(waiting.answer, style = MaterialTheme.typography.labelLarge.writtenIn(waiting.language))
            }
        }
        // What came back is on the other side of what was asked.
        if (answer != null && (picked != null || answer.papers.isNotEmpty())) {
            Side(isMine = !said.isMine) {
                picked?.let { SaidBubble(it, said.language, isMine = !said.isMine, picked = true) }
                if (answer.papers.isNotEmpty()) TheirFiles(app, said.deliveryId, answer.papers, mayOpen = answer.mayOpenPapers)
                said.answeredAt?.let { Detail(showSchoolMoment(it.toJavaInstant(), timeZone)) }
            }
        }
    }
}

@Composable
private fun Side(
    isMine: Boolean,
    content: @Composable ColumnScope.() -> Unit,
) = Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp), if (isMine) Alignment.End else Alignment.Start, content)

@Composable
private fun Detail(words: String) {
    Text(words, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
}

@Composable
private fun SaidBubble(
    words: String,
    language: String,
    isMine: Boolean,
    picked: Boolean = false,
) {
    val colors = MaterialTheme.colorScheme
    Surface(
        modifier = Modifier.widthIn(max = 480.dp),
        shape =
            RoundedCornerShape(
                topStart = 16.dp,
                topEnd = 16.dp,
                bottomStart = if (isMine) 16.dp else 4.dp,
                bottomEnd = if (isMine) 4.dp else 16.dp,
            ),
        color = if (isMine) colors.primary else colors.surfaceContainerHigh,
        contentColor = if (isMine) colors.onPrimary else colors.onSurface,
    ) {
        Row(
            Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
            Arrangement.spacedBy(6.dp),
            Alignment.CenterVertically,
        ) {
            if (picked) {
                Icon(painterResource(ZoonkR.drawable.ic_check), stringResource(R.string.school_look_picked), Modifier.size(16.dp))
            }
            Text(words, style = MaterialTheme.typography.bodyLarge.writtenIn(language))
        }
    }
}

/** How far something this person sent got. */
@Composable
private fun Reached(said: SeeThreadOutputMessagesInner) {
    when (said.state) {
        DeliveryState.UNREACHED, DeliveryState.STOPPED -> {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(painterResource(ZoonkR.drawable.ic_warning), contentDescription = null, Modifier.size(14.dp))
                Detail(stringResource(R.string.school_messages_not_arrived))
            }
        }

        DeliveryState.SENT -> {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                if (said.isOpened) DoneMark(Modifier.size(14.dp))
                Detail(stringResource(if (said.isOpened) R.string.school_messages_read else R.string.school_messages_sent))
            }
        }

        else -> {
            Icon(
                painterResource(ZoonkR.drawable.ic_schedule),
                contentDescription = stringResource(R.string.school_messages_on_its_way),
                Modifier.size(14.dp),
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun WriteBar(
    model: TalkViewModel,
    to: String,
) {
    val label = stringResource(R.string.school_messages_write_to, to)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        model.problem?.let {
            InlineFailure(
                stringResource(
                    when (it) {
                        TalkProblem.NobodyToTell -> R.string.school_messages_nobody
                        TalkProblem.Failed -> R.string.school_messages_failed
                    },
                ),
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
            OutlinedTextField(
                state = model.words,
                modifier = Modifier.weight(1f).semantics { contentDescription = label },
                placeholder = { Text(label) },
                maxLength = MAX_WORDS,
                lineLimits = TextFieldLineLimits.MultiLine(maxHeightInLines = MOST_LINES),
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
            )
            DrawnBox {
                FilledIconButton(
                    onClick = model::send,
                    modifier = Modifier.size(44.dp),
                    enabled = model.words.text.isNotBlank(),
                    busy = model.isSending,
                    colors = sendButtonColors(),
                ) { Icon(painterResource(ZoonkR.drawable.ic_send), contentDescription = stringResource(R.string.school_messages_send)) }
            }
        }
        KeptNotice()
    }
}

@Composable
private fun KeptNotice() {
    Text(
        stringResource(R.string.school_messages_kept),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodySmall,
    )
}
