package com.zoonk.schools.family

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.collectShown
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.MenuSelect
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.SelectRow
import com.zoonk.android.ui.components.Switch
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.dividedRows
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.joinSentences
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ChooseLanguageInput
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.SeeAiChoiceOutput
import com.zoonk.schools.api.models.SeeFamilyOutput
import com.zoonk.schools.api.models.SeeFamilyOutputAdultsInner
import com.zoonk.schools.api.models.SeeFamilyOutputAskedInner
import com.zoonk.schools.api.models.SeeFamilyOutputContactsInner
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.schools.data.FamilyDetails
import com.zoonk.schools.data.FamilyStore
import com.zoonk.schools.ui.CodeEntry
import com.zoonk.schools.ui.CodeKind
import com.zoonk.schools.ui.Face
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SchoolLine
import com.zoonk.schools.ui.cursorHere
import com.zoonk.schools.ui.relationName
import com.zoonk.schools.ui.shown
import kotlinx.coroutines.launch
import java.util.Locale
import java.util.UUID
import com.zoonk.android.R as ZoonkR

private val ROW_ACTION = 18.dp
private val TOUCH = 48.dp
private const val MAX_ADDRESS = 200
private const val MAX_NAME = 100
private const val MAX_WORDS = 2000

private enum class Adding { Contact, Adult, Alert }

private val RELATIONS = listOf("mother", "father", "grandmother", "grandfather", "aunt", "uncle", "guardian")

/** What a family keeps about itself for one child. */
@Composable
fun DetailsScreen(
    store: FamilyStore,
    child: ListChildrenOutputInner,
    school: WhoAmIOutputSchoolsInner?,
    model: DetailsViewModel,
    onBack: () -> Unit,
) {
    val resource = store.details(UUID.fromString(child.id))
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    var adding by rememberSaveable { mutableStateOf<Adding?>(null) }
    val close = {
        adding = null
        model.clearSheets()
        model.forgetProblem()
    }

    VisitOf(model.visit)
    ActOn(model.saved) { close() }

    ResourceScaffold(state, onBack, onRetry = { scope.launch { resource.refresh() } }, onGoHome = onBack) { details ->
        val title = stringResource(R.string.school_family_yours)
        PageScaffold(onBack = onBack, title = { Text(title) }, columnWidth = FAMILY_WIDTH) { padding ->
            Column(
                Modifier
                    .padding(padding)
                    .verticalScroll(rememberBarScrollState())
                    .centeredColumn(FAMILY_WIDTH)
                    .padding(pagePadding()),
                Arrangement.spacedBy(36.dp),
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    PageTitleRow(title)
                    SchoolLine(school?.shown, child.className)
                }
                // What went wrong in a sheet is said there.
                Kept(details, child.name, model, model.problem.takeIf { adding == null }) {
                    model.startAdding()
                    adding = it
                }
            }
        }
    }
    when (adding) {
        Adding.Contact -> {
            ContactSheet(model, close)
        }

        Adding.Adult -> {
            AdultSheet(model, close)
        }

        Adding.Alert -> {
            AlertSheet(model, close)
        }

        null -> {}
    }
}

@Composable
private fun ColumnScope.Kept(
    details: FamilyDetails,
    childName: String,
    model: DetailsViewModel,
    problem: ChangeProblem?,
    onAdd: (Adding) -> Unit,
) {
    problem?.let {
        InlineFailure(
            stringResource(
                when (it.reason) {
                    "lastOne" -> R.string.school_family_reach_last
                    "tellingThem" -> R.string.school_family_reach_telling
                    "tooMany" -> R.string.school_family_too_many
                    else -> R.string.school_not_saved
                },
            ),
        )
    }
    WhoPicksUp(details.family, model) { onAdd(Adding.Adult) }
    WhatWeKnow(details.family, model) { onAdd(Adding.Alert) }
    HowWeReachYou(details.family, model) { onAdd(Adding.Contact) }
    AiChoice(details.ai, childName, model)
}

@Composable
private fun RowAction(
    @DrawableRes icon: Int,
    label: String,
    model: DetailsViewModel,
    onAct: () -> Unit,
) {
    // As quiet as the row's own mark, and ending where the other rows end.
    val size = ROW_ACTION * glyphScale()
    IconButton(onClick = onAct, modifier = Modifier.offset(x = (TOUCH - size) / 2), enabled = model.busy == null) {
        Icon(painterResource(icon), contentDescription = label, Modifier.size(size), tint = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun QuietIcon(
    @DrawableRes icon: Int,
) = MarkIcon(icon, tint = MaterialTheme.colorScheme.onSurfaceVariant)

@Composable
private fun AddRow(
    words: String,
    onAdd: () -> Unit,
) = ListRow(headline = { Text(words) }, onClick = onAdd, leading = { QuietIcon(ZoonkR.drawable.ic_add) }, chevron = false)

/** Where the school writes to this person, and in which language. */
@Composable
private fun HowWeReachYou(
    family: SeeFamilyOutput,
    model: DetailsViewModel,
    onAdd: () -> Unit,
) {
    Column {
        Section(
            stringResource(R.string.school_family_reach),
            family.contacts,
            after = { AddRow(stringResource(R.string.school_family_reach_add), onAdd) },
        ) { contact ->
            ListRow(
                headline = { Text(contact.shown, textDecoration = TextDecoration.LineThrough.takeIf { contact.isOff }) },
                leading = { QuietIcon(contact.channel.icon()) },
                supporting = listRowDescription(stringResource(R.string.school_family_reach_off).takeIf { contact.isOff }),
                trailing = {
                    RowAction(ZoonkR.drawable.ic_delete, stringResource(R.string.school_family_remove, contact.shown), model) {
                        model.removeContact(contact.id)
                    }
                },
            )
        }
        Column(Modifier.bleed(16.dp).dividedRows()) {
            SelectRow(
                icon = ZoonkR.drawable.ic_translate,
                label = stringResource(R.string.school_family_language),
                shown = ownName(family.language),
                options = LANGUAGES,
                optionLabel = { ownName(it.value) },
                onPick = model::chooseLanguage,
                pending = model.busy == "language",
            )
        }
    }
}

@DrawableRes
private fun SeeFamilyOutputContactsInner.Channel.icon(): Int =
    when (this) {
        SeeFamilyOutputContactsInner.Channel.EMAIL -> ZoonkR.drawable.ic_mail
        SeeFamilyOutputContactsInner.Channel.CALL -> ZoonkR.drawable.ic_call
        else -> ZoonkR.drawable.ic_mobile
    }

/** Each language by its own name, so nobody looks for "Arabic" in a language they don't read. */
private fun ownName(language: String): String = Locale.forLanguageTag(language).let { it.getDisplayLanguage(it) }

private val LANGUAGES = ChooseLanguageInput.Language.entries.sortedBy { ownName(it.value).lowercase() }

/** The child's adults, and what the office still has to answer. */
@Composable
private fun WhoPicksUp(
    family: SeeFamilyOutput,
    model: DetailsViewModel,
    onAdd: () -> Unit,
) {
    // A list the school brought says who the parents are, and never who picks up.
    val isSaid = family.adults.any { it.mayPickUp }
    Section(
        stringResource(R.string.school_family_pick_up),
        family.adults.map(PickUpRow::Adult) + family.asked.map(PickUpRow::Asked),
        after = { AddRow(stringResource(R.string.school_family_add_someone), onAdd) },
    ) { row ->
        when (row) {
            is PickUpRow.Adult -> {
                val isAsked = family.asked.any { it.what == "remove" && it.name == row.adult.name }
                AdultRow(row.adult, isSaid, mayAskToRemove = !row.adult.isMe && !isAsked, model)
            }

            is PickUpRow.Asked -> {
                AskedRow(row.asked, model)
            }
        }
    }
}

private sealed interface PickUpRow {
    class Adult(
        val adult: SeeFamilyOutputAdultsInner,
    ) : PickUpRow

    class Asked(
        val asked: SeeFamilyOutputAskedInner,
    ) : PickUpRow
}

@Composable
private fun AdultRow(
    adult: SeeFamilyOutputAdultsInner,
    isSaid: Boolean,
    mayAskToRemove: Boolean,
    model: DetailsViewModel,
) {
    val who = if (adult.isMe) stringResource(R.string.school_family_you) else relationName(adult.relation)
    val pickUp = stringResource(if (isSaid) R.string.school_family_pick_up_no else R.string.school_family_pick_up_unsaid)
    ListRow(
        headline = { Text(adult.name) },
        leading = { Face(adult.initials) },
        supporting = listRowDescription(listOf(who, pickUp.takeIf { !adult.mayPickUp }).factsLine()),
        trailing =
            if (mayAskToRemove) {
                {
                    RowAction(R.drawable.ic_person_remove, stringResource(R.string.school_family_ask_remove, adult.name), model) {
                        model.askToRemove(adult.id)
                    }
                }
            } else {
                null
            },
    )
}

@Composable
private fun AskedRow(
    asked: SeeFamilyOutputAskedInner,
    model: DetailsViewModel,
) {
    val isRemoval = asked.what == "remove"
    ListRow(
        headline = { Text(if (isRemoval) stringResource(R.string.school_family_remove, asked.name) else asked.name) },
        leading = { QuietIcon(ZoonkR.drawable.ic_circle_dashed) },
        supporting =
            listRowDescription(
                listOf(
                    if (isRemoval) null else relationName(asked.relation),
                    stringResource(R.string.school_family_waiting),
                ).factsLine(),
            ),
        trailing = { UndoButton(model) { model.forgetAsked(asked.id) } },
    )
}

@Composable
private fun UndoButton(
    model: DetailsViewModel,
    onUndo: () -> Unit,
) = TextButton(onClick = onUndo, enabled = model.busy == null) { Text(stringResource(R.string.school_family_undo)) }

/** What everyone at school who's with the child reads, in the school's words. It changes nothing until the office does. */
@Composable
private fun WhatWeKnow(
    family: SeeFamilyOutput,
    model: DetailsViewModel,
    onAdd: () -> Unit,
) {
    val asked = family.askedAlert
    val add = if (family.alerts.isEmpty()) R.string.school_family_known_add else R.string.school_family_known_wrong
    Section(
        stringResource(R.string.school_family_known),
        family.alerts,
        after = {
            if (asked != null) {
                ListRow(
                    headline = { Text(asked) },
                    leading = { QuietIcon(ZoonkR.drawable.ic_circle_dashed) },
                    supporting = listRowDescription(stringResource(R.string.school_family_waiting)),
                    trailing = { UndoButton(model, model::forgetAlert) },
                )
            } else {
                AddRow(stringResource(add), onAdd)
            }
        },
    ) { alert ->
        ListRow(
            headline = { Text(alert) },
            leading = { MarkIcon(ZoonkR.drawable.ic_warning, tint = MaterialTheme.zoonk.warning) },
        )
    }
}

/** A family's yes or no to AI for one child, and what changes with it. */
@Composable
private fun AiChoice(
    choice: SeeAiChoiceOutput,
    childName: String,
    model: DetailsViewModel,
) {
    val label = stringResource(R.string.school_family_ai_may, childName)
    var expanded by rememberSaveable { mutableStateOf(false) }
    val saysNo = choice.isMine
    val words =
        listOfNotNull(
            stringResource(R.string.school_family_ai_if_off).takeIf { !saysNo && !choice.isOther },
            stringResource(R.string.school_family_ai_without, childName),
            stringResource(R.string.school_family_ai_translated, childName).takeIf { choice.isTranslated },
            stringResource(R.string.school_family_ai_other).takeIf { !saysNo && choice.isOther },
        ).joinSentences()
    Section(stringResource(R.string.school_family_ai), listOf(choice)) {
        ListRow(
            headline = { Text(label) },
            leading = { KindPicture(PictureKind.Ai, 40.dp) },
            onClick = { expanded = !expanded },
            supporting = listRowDescription(words.takeIf { expanded || saysNo }),
            trailing = {
                Switch(
                    checked = !saysNo,
                    onCheckedChange = {
                        expanded = true
                        model.sayAi(it)
                    },
                    modifier = Modifier.semantics { contentDescription = label },
                    enabled = model.busy == null,
                )
            },
        )
    }
}

/** A new phone or address: typed, then proved with the code that arrives there. */
@Composable
private fun ContactSheet(
    model: DetailsViewModel,
    onClose: () -> Unit,
) {
    val sentTo = model.sentTo
    // Six digits go by themselves, so nothing there asks to be pressed.
    val isTypingCode = sentTo != null && model.problem?.reason !in setOf("gone", "tooMany")
    val problem =
        model.problem?.let {
            stringResource(
                when (it.reason) {
                    "cantReach" -> R.string.school_family_reach_cannot
                    "unreadable" -> R.string.school_enter_address_unreadable
                    "tooMany" -> R.string.school_enter_too_many
                    "wrong" -> R.string.school_enter_code_wrong
                    "gone" -> R.string.school_enter_code_gone
                    "tellingThem" -> R.string.school_family_reach_telling
                    else -> R.string.school_not_saved
                },
            )
        }
    FamilySheet(
        title =
            if (sentTo == null) {
                stringResource(R.string.school_family_reach_add_title)
            } else {
                stringResource(R.string.school_enter_code_sent, sentTo)
            },
        action =
            if (isTypingCode) {
                null
            } else {
                stringResource(if (sentTo == null) R.string.school_enter_send_code else R.string.school_enter_send_new_code)
            },
        busy = model.busy == "code",
        canSend = model.address.text.isNotBlank() && model.busy != "prove",
        problem = problem,
        onSend = model::askCode,
        onClose = onClose,
    ) {
        if (sentTo == null) {
            OutlinedTextField(
                state = model.address,
                modifier = Modifier.fillMaxWidth().cursorHere(),
                readOnly = model.busy != null,
                label = stringResource(R.string.school_enter_address),
                maxLength = MAX_ADDRESS,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, autoCorrectEnabled = false),
                lineLimits = TextFieldLineLimits.SingleLine,
            )
        } else if (isTypingCode) {
            CodeEntry(
                model.code,
                CodeKind.Digits,
                stringResource(R.string.school_enter_code),
                problem,
                busy = model.busy == "prove",
                onFull = model::proveContact,
            )
            TextButton(onClick = model::askCode, enabled = model.busy == null, edge = ButtonEdge.Start) {
                Text(stringResource(R.string.school_enter_send_new_code))
            }
        }
    }
}

/** Someone the office says yes to first. */
@Composable
private fun AdultSheet(
    model: DetailsViewModel,
    onClose: () -> Unit,
) {
    var relation by rememberSaveable { mutableStateOf("grandmother") }
    FamilySheet(
        title = stringResource(R.string.school_family_add_someone_title),
        action = stringResource(R.string.school_family_ask_office),
        busy = model.busy != null,
        canSend = model.givenName.text.isNotBlank(),
        problem =
            model.problem?.let {
                stringResource(if (it.reason == "tooMany") R.string.school_family_too_many else R.string.school_not_saved)
            },
        onSend = { model.askForAdult(relation) },
        onClose = onClose,
    ) {
        val names = KeyboardOptions(capitalization = KeyboardCapitalization.Words)
        OutlinedTextField(
            state = model.givenName,
            modifier = Modifier.fillMaxWidth().cursorHere(),
            label = stringResource(R.string.school_family_first_name),
            maxLength = MAX_NAME,
            keyboardOptions = names,
            lineLimits = TextFieldLineLimits.SingleLine,
        )
        OutlinedTextField(
            state = model.familyName,
            modifier = Modifier.fillMaxWidth(),
            label = stringResource(R.string.school_family_last_name),
            maxLength = MAX_NAME,
            keyboardOptions = names,
            lineLimits = TextFieldLineLimits.SingleLine,
        )
        MenuSelect(
            label = stringResource(R.string.school_family_relation),
            options = RELATIONS,
            value = relation,
            optionLabel = { relationName(it) },
            onPick = { relation = it },
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

@Composable
private fun AlertSheet(
    model: DetailsViewModel,
    onClose: () -> Unit,
) {
    val title = stringResource(R.string.school_family_known_title)
    FamilySheet(
        title = title,
        action = stringResource(R.string.school_family_known_send),
        busy = model.busy != null,
        canSend = model.alert.text.isNotBlank(),
        problem = model.problem?.let { stringResource(R.string.school_not_saved) },
        onSend = model::correctAlert,
        onClose = onClose,
    ) {
        OutlinedTextField(
            state = model.alert,
            modifier = Modifier.fillMaxWidth().cursorHere().semantics { contentDescription = title },
            maxLength = MAX_WORDS,
            lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = 3, maxHeightInLines = 8),
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
        )
    }
}
