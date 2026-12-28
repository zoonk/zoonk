package com.zoonk.schools.writing

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.collectShown
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.PageHeader
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.SelectionChips
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.format.languageName
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.schools.R
import com.zoonk.schools.api.models.MessageAsks
import com.zoonk.schools.api.models.MessageAsksChoice
import com.zoonk.schools.api.models.MessageAsksKind
import com.zoonk.schools.api.models.SchoolAreaAction
import com.zoonk.schools.api.models.SeeRecipientsOutput
import com.zoonk.schools.api.models.SeeRecipientsOutputStudentsInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.NewMessage
import com.zoonk.schools.data.WrittenTo
import com.zoonk.schools.navigation.NewMessagePage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SentMessagePage
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.NobodyToWrite
import kotlinx.coroutines.launch
import com.zoonk.android.R as ZoonkR

private val COLUMN = 640.dp
private const val MOST_LETTERS = 2000
private const val FEWEST_OPTIONS = 2

/** What a message asks a family for, in the order they're offered. */
internal enum class Asks(
    @param:StringRes val words: Int,
) {
    Nothing(R.string.school_writing_asks_nothing),
    YesNo(R.string.school_writing_asks_yes_no),
    Signature(R.string.school_writing_asks_signature),
    File(R.string.school_writing_asks_file),
    Choice(R.string.school_writing_asks_choice),
}

/**
 * Writes to families. From a student's page it's for that family alone, and from a class it starts with the fewest it could be for,
 * with the whole class one tap away.
 */
@Composable
internal fun NewMessageScreen(
    page: NewMessagePage,
    app: SchoolsContainer,
    model: NewMessageViewModel,
    navigator: SchoolNavigator,
    onTalk: (deliveryId: String) -> Unit,
) {
    val back: () -> Unit = { navigator.back() }
    VisitOf(model.visit)
    ActOn(model.sent) { sent ->
        navigator.back()
        if (sent.isTalk) onTalk(sent.deliveryId) else navigator.open(SentMessagePage(sent.deliveryId))
        val opened = navigator.current
        // They may be somewhere else by then.
        app.scope.launch { app.offerTakingBack(sent.deliveryId, onTakenBack = { if (navigator.current == opened) navigator.back() }) }
    }

    val classId = page.classId
    if (classId == null) {
        Writing(page, null, model, back)
    } else {
        val resource = remember(classId) { app.writing.recipients(classId) }
        val state by resource.collectShown()
        val scope = rememberCoroutineScope()
        ResourceScaffold(state, back, onRetry = { scope.launch { resource.refresh() } }, onGoHome = back) { recipients ->
            val unreached = recipients.students.firstOrNull { it.personId == page.personId && it.adults.isEmpty() }
            if (unreached == null) Writing(page, recipients, model, back) else Unreached(unreached.name, recipients.className, back)
        }
    }
}

/** In place of a box whose words would reach nobody. */
@Composable
private fun Unreached(
    name: String,
    className: String,
    onBack: () -> Unit,
) {
    val canAdd =
        LocalPeopleHere.current.school
            ?.areas
            ?.get("contacts") == SchoolAreaAction.CHANGE
    PageScaffold(onBack, columnWidth = COLUMN) { bars ->
        Column(Modifier.padding(bars).centeredColumn(COLUMN).padding(pagePadding()), Arrangement.spacedBy(28.dp)) {
            PageHeader(name, className)
            NobodyToWrite(canAdd)
        }
    }
}

/** For the moment it's still here. */
private suspend fun SchoolsContainer.offerTakingBack(
    deliveryId: String,
    onTakenBack: () -> Unit,
) {
    if (snackbars.showForResult(R.string.school_messages_sent, ZoonkR.string.plan_undo) != SnackbarResult.ActionPerformed) return
    if (writing.takeBack(deliveryId) is MutationResult.Done) onTakenBack() else snackbars.show(R.string.school_writing_on_its_way)
}

@Composable
private fun Writing(
    page: NewMessagePage,
    recipients: SeeRecipientsOutput?,
    model: NewMessageViewModel,
    onBack: () -> Unit,
) {
    val students = recipients?.students.orEmpty()
    val groups = recipients?.groups.orEmpty()
    val reached = students.filter { it.adults.isNotEmpty() }.map { it.personId }
    val isForOne = page.personId != null
    var who by rememberSaveable {
        val first = groups.firstOrNull { group -> group.personIds.any { it in reached } }
        mutableStateOf(if (isForOne) SOME else first?.id ?: SOME)
    }
    var picked by rememberSaveable { mutableStateOf(listOfNotNull(page.personId)) }
    var asks by rememberSaveable { mutableStateOf(Asks.Nothing) }
    var options by rememberSaveable { mutableStateOf(listOf("", "")) }
    val words = rememberTextFieldState()

    val chosen =
        when (who) {
            ALL -> students.map { it.personId }
            SOME -> picked
            else -> groups.firstOrNull { it.id == who }?.personIds.orEmpty()
        }
    val isGone = who != ALL && who != SOME && groups.none { it.id == who }
    val people = students.filter { it.personId in chosen }
    val given = options.map { it.trim() }.filter { it.isNotEmpty() }
    val classId = page.classId
    val canSend =
        words.text.isNotBlank() && (classId == null || people.any { it.adults.isNotEmpty() }) &&
            (asks != Asks.Choice || given.size >= FEWEST_OPTIONS)
    val send = {
        val to = if (classId == null) WrittenTo.School(page.schoolId) else WrittenTo.Class(classId, chosen.takeIf { who != ALL })
        model.send(
            NewMessage(to, words.text.toString().trim(), asks.toSend(given)),
            isTalk = classId != null && chosen.size == 1 && students.size > 1,
        )
    }

    PageScaffold(
        onBack,
        Modifier.imePadding(),
        bottomBar = {
            val trouble = if (isGone) R.string.school_writing_class_changed else model.failed
            trouble?.let { InlineFailure(stringResource(it)) }
            Button(send, Modifier.fillMaxWidth(), enabled = canSend, busy = model.isSending, size = ButtonSize.Large) {
                Text(stringResource(R.string.school_messages_send))
            }
        },
        columnWidth = COLUMN,
    ) { bars ->
        Column(
            Modifier
                .padding(bars)
                .verticalScroll(rememberBarScrollState())
                .centeredColumn(COLUMN)
                .padding(pagePadding()),
            Arrangement.spacedBy(28.dp),
        ) {
            val forOne = people.singleOrNull()?.takeIf { isForOne }
            if (forOne == null) {
                PageTitleRow(stringResource(R.string.school_writing_new))
            } else {
                PageHeader(formatList(forOne.adults, currentLocale()), factsLine(forOne.name, recipients?.className))
            }
            if (recipients != null && !isForOne) {
                WhoFor(recipients, who, picked, onWho = { who = it }) {
                    picked = it
                    who = SOME
                }
            }
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                val label = stringResource(R.string.school_messages_words)
                OutlinedTextField(
                    words,
                    Modifier.fillMaxWidth().semantics { contentDescription = label },
                    placeholder = { Text(label) },
                    maxLength = MOST_LETTERS,
                    lineLimits = TextFieldLineLimits.MultiLine(5),
                )
                Text(
                    stringResource(R.string.school_messages_kept),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            Labeled(R.string.school_writing_need_back) {
                SelectionChips {
                    Asks.entries.forEach { SelectionChip(stringResource(it.words), it == asks, { asks = it }, role = Role.RadioButton) }
                }
            }
            if (asks == Asks.Choice) OptionFields(options) { options = it }
            Delivery(people, isPicked = !isForOne && who == SOME && people.isNotEmpty())
        }
    }
}

private fun Asks.toSend(options: List<String>): MessageAsks? {
    val kind =
        when (this) {
            Asks.Nothing -> return null
            Asks.Choice -> return MessageAsks.MessageAsksChoiceValue(MessageAsksChoice(MessageAsksChoice.Kind.CHOICE, options))
            Asks.YesNo -> MessageAsksKind.Kind.YES_NO
            Asks.Signature -> MessageAsksKind.Kind.SIGNATURE
            Asks.File -> MessageAsksKind.Kind.FILE
        }
    return MessageAsks.MessageAsksKindValue(MessageAsksKind(kind))
}

@Composable
internal fun Labeled(
    @StringRes label: Int,
    content: @Composable () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(stringResource(label), style = MaterialTheme.typography.titleSmall)
        content()
    }
}

/** Whom it goes to by name, in how many languages, and whose family wouldn't get it. */
@Composable
private fun Delivery(
    people: List<SeeRecipientsOutputStudentsInner>,
    isPicked: Boolean,
) {
    val locale = currentLocale()
    val languages = people.flatMap { it.languages }.distinct()
    val silent = people.filter { it.adults.isEmpty() }
    if (!isPicked && languages.size <= 1 && silent.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (isPicked) Text(formatList(people.map { it.name }, locale), style = MaterialTheme.typography.bodyMedium)
        if (languages.size > 1) {
            Fact(
                ZoonkR.drawable.ic_translate,
                MaterialTheme.colorScheme.onSurfaceVariant,
                formatList(
                    languages.map {
                        languageName(it, locale)
                    },
                    locale,
                ),
            )
        }
        if (silent.isNotEmpty()) {
            val names = formatList(silent.map { it.name }, locale)
            Fact(ZoonkR.drawable.ic_warning, MaterialTheme.zoonk.warning, stringResource(R.string.school_writing_no_adult_for, names))
        }
    }
}

@Composable
internal fun Fact(
    icon: Int,
    tint: Color,
    words: String,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        MarkIcon(icon, size = 18.dp, tint = tint)
        Text(words, style = MaterialTheme.typography.bodyMedium)
    }
}
