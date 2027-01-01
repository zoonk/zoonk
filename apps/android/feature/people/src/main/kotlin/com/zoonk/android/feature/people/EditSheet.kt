package com.zoonk.android.feature.people

import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.relocation.bringIntoView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.core.graphics.get
import com.zoonk.android.R
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.SelectionChips
import com.zoonk.android.ui.components.Switch
import com.zoonk.android.ui.components.TitledSheet
import java.net.URI
import java.util.UUID

/** What one thing on the page holds, in one sheet that Save closes. "⋯" removes it. */
@Composable
internal fun EditSheet(
    title: String,
    pages: OwnPageViewModel,
    isReady: Boolean,
    onSave: () -> Unit,
    /** What's known of it that can't be changed here, such as the level they passed. */
    line: String? = null,
    onRemove: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) = TitledSheet(
    title,
    onDismiss = pages::close,
    line = line,
    menu = onRemove?.let { remove -> { RemoveMenu(isBusy = pages.saving != null, remove) } },
    footer = {
        SheetFooter(failure = pages.problem?.let { stringResource(it.words) }) {
            Button(
                onClick = onSave,
                modifier = Modifier.fillMaxWidth(),
                enabled = isReady && pages.saving != PageWork.Remove,
                busy = pages.saving == PageWork.Save,
                size = ButtonSize.Large,
            ) { Text(stringResource(R.string.people_save)) }
        }
    },
    content = content,
)

@Composable
private fun RemoveMenu(
    isBusy: Boolean,
    onRemove: () -> Unit,
) {
    var isOpen by remember { mutableStateOf(false) }
    Box {
        MoreButton(onClick = { isOpen = true }, contentDescription = stringResource(R.string.brands_more_options), enabled = !isBusy)
        DropdownMenu(expanded = isOpen, onDismissRequest = { isOpen = false }) {
            DropdownMenuItem(
                text = { Text(stringResource(R.string.people_remove)) },
                onClick = {
                    isOpen = false
                    onRemove()
                },
                leadingIcon = { Icon(painterResource(R.drawable.ic_delete), contentDescription = null) },
                colors =
                    MenuDefaults.itemColors(
                        textColor = MaterialTheme.colorScheme.error,
                        leadingIconColor = MaterialTheme.colorScheme.error,
                    ),
            )
        }
    }
}

internal val TextFieldState.words: String get() = text.trim().toString()

/** A field of one's own page. Words others can't be shown are marked under it until they're changed. */
@Composable
internal fun PageField(
    state: TextFieldState,
    pages: OwnPageViewModel,
    maxLength: Int,
    modifier: Modifier = Modifier,
    label: String? = null,
    /** What it's called where nothing on the screen says it. */
    spoken: String? = null,
    placeholder: String? = null,
    minLines: Int = 1,
    isWrong: Boolean = false,
    /** What the field saves, when it isn't what's typed: a web address made whole. */
    value: String? = state.words,
    keyboardOptions: KeyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
    onDone: (() -> Unit)? = null,
) {
    val isRefused = !value.isNullOrEmpty() && value in pages.refusedWords
    val refused = stringResource(R.string.people_words_refused)
    val intoView = remember { BringIntoViewRequester() }
    // It may be out of sight in a long sheet.
    LaunchedEffect(isRefused) { if (isRefused) intoView.bringIntoView() }

    OutlinedTextField(
        state = state,
        modifier =
            modifier.fillMaxWidth().bringIntoViewRequester(intoView).semantics {
                spoken?.let { contentDescription = it }
                if (isRefused) error(refused)
            },
        label = label,
        placeholder = placeholder?.let { { Text(it) } },
        supportingText = if (isRefused) ({ Text(refused) }) else null,
        isError = isRefused || isWrong,
        maxLength = maxLength,
        keyboardOptions = keyboardOptions,
        onKeyboardAction = onDone?.let { { _ -> it() } },
        lineLimits = if (minLines == 1) TextFieldLineLimits.SingleLine else TextFieldLineLimits.MultiLine(minHeightInLines = minLines),
    )
}

/** A web address or an email: no capitals, no corrections. */
internal fun addressKeyboard(
    type: KeyboardType = KeyboardType.Uri,
    action: ImeAction = ImeAction.Default,
) = KeyboardOptions(capitalization = KeyboardCapitalization.None, autoCorrectEnabled = false, keyboardType = type, imeAction = action)

/** A field for one thing at a time, with the way to add what's typed beside it. */
@Composable
internal fun AddField(
    isReady: Boolean,
    isBusy: Boolean,
    onAdd: () -> Unit,
    field: @Composable (Modifier) -> Unit,
) = Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
    field(Modifier.weight(1f))
    // As tall as the field it's for, whose touch target starts a little above it.
    OutlinedButton(onClick = onAdd, Modifier.padding(top = 2.dp).heightIn(min = 44.dp), enabled = isReady, busy = isBusy) {
        Text(stringResource(R.string.people_add))
    }
}

/** What a group of fields or choices is about, as a field's own label reads. */
@Composable
internal fun FieldGroup(
    label: String,
    content: @Composable ColumnScope.() -> Unit,
) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    Text(label, style = MaterialTheme.typography.titleSmall)
    content()
}

/** A switch among a sheet's fields. */
@Composable
internal fun SwitchLine(
    label: String,
    isOn: Boolean,
    problem: PageOutcome? = null,
    onChange: (Boolean) -> Unit,
) = Column {
    Row(
        Modifier.fillMaxWidth().toggleable(value = isOn, role = Role.Switch, onValueChange = onChange).heightIn(min = 48.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium))
        Switch(checked = isOn, onCheckedChange = null)
    }
    RowProblem(problem)
}

/** Why a row's last change didn't save, under it. */
@Composable
internal fun RowProblem(
    problem: PageOutcome?,
    style: TextStyle = MaterialTheme.typography.bodyMedium,
) {
    problem?.let {
        Text(
            stringResource(it.rowWords),
            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            color = MaterialTheme.colorScheme.error,
            style = style,
        )
    }
}

/** Any of a few things of theirs, each on or off. */
@Composable
internal fun Picks(
    label: String,
    options: List<Pair<UUID, String>>,
    picked: List<UUID>,
    onChange: (List<UUID>) -> Unit,
) {
    if (options.isEmpty()) return
    FieldGroup(label) {
        SelectionChips {
            options.forEach { (id, name) ->
                SelectionChip(name, selected = id in picked, onClick = { onChange(if (id in picked) picked - id else picked + id) })
            }
        }
    }
}

internal val UUIDS_SAVER =
    listSaver<List<UUID>, String>(save = { ids -> ids.map { it.toString() } }, restore = { ids -> ids.map(UUID::fromString) })

/** "example.com" is what people type, so it becomes a whole address. Null when it can't be one. */
internal fun webAddress(typed: String): String? {
    val text = typed.trim()
    if (text.isEmpty() || text.any(Char::isWhitespace)) return null
    val rest = text.replaceFirst(WEB_SCHEME, "")
    val uri = runCatching { URI("https://$rest") }.getOrNull() ?: return null
    return uri.toString().takeIf { uri.host?.contains('.') == true }
}

/** A saved web address as people read it. */
internal fun addressLabel(url: String): String = url.removePrefix("https://").removePrefix("www.").removeSuffix("/")

private val WEB_SCHEME = Regex("^https?://", RegexOption.IGNORE_CASE)

/** The API's `PAGE_TEXT_LIMITS`. */
internal object PageLimits {
    const val ABOUT = 2_000
    const val CONTACT = 320
    const val INTEREST = 100
    const val INTEREST_LINE = 100
    const val LINE = 160
    const val PLACE = 80
    const val PLACE_NAME = 120
    const val PROJECT_LINE = 200
    const val PROJECT_TITLE = 100
    const val ROLE_LINE = 400
    const val ROLE_TITLE = 100
    const val SKILL = 80
    const val URL = 500

    /** How many addresses a page holds. */
    const val LINKS = 12
}
