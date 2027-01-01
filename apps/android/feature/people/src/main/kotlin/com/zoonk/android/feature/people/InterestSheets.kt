package com.zoonk.android.feature.people

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.core.graphics.get
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.catalog.CatalogQuery
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListRowPlus
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.PageSection
import com.zoonk.android.ui.components.ProductMark
import com.zoonk.android.ui.components.SECTION_TITLE_GAP
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.isLargeText
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.CatalogSearchResponseProductsInner
import com.zoonk.api.models.InterestSuggestion
import com.zoonk.api.models.OwnInterest
import com.zoonk.api.models.OwnPage
import com.zoonk.api.models.PageInterestInput
import com.zoonk.api.models.PageVisibilityInput
import kotlinx.serialization.json.add
import java.util.UUID

/** One they added: its words, whether people see it, and whether the product's own page names them. */
@Composable
internal fun InterestSheet(
    sheet: PageSheet.Interest,
    page: OwnPage,
    pages: OwnPageViewModel,
) {
    val id = UUID.fromString(sheet.id)
    val interest = page.interests.firstOrNull { it.id == id }
    if (interest == null) {
        LaunchedEffect(Unit) { pages.close() }
        return
    }
    val title = rememberTextFieldState(interest.title)
    val line = rememberTextFieldState(interest.line.orEmpty())
    var kind by rememberSaveable { mutableStateOf(InterestKind.of(interest.verb.value)) }
    val typed = listOf(title.words, line.words)
    val product = interest.product

    fun show(
        isShown: Boolean,
        isOnProductPage: Boolean,
        row: String,
    ) = pages.change(
        PageChange.Visibility(
            PageVisibilityInput(
                id = id,
                isShown = isShown,
                section = PageSection.Interests.visibility,
                isOnProductPage = isOnProductPage,
            ),
        ),
        edit = { current ->
            current.copy(
                interests =
                    current.interests.map { if (it.id == id) it.copy(isShown = isShown, isOnProductPage = isOnProductPage) else it },
            )
        },
        typed,
        row,
    )

    EditSheet(
        title = stringResource(R.string.people_edit_interest),
        pages = pages,
        // One of a kind newer than the build keeps it until they pick another.
        isReady = title.words.isNotEmpty() && kind != null,
        onSave = {
            kind?.let { picked ->
                val keepsProduct = picked == InterestKind.Use && title.words == interest.title
                pages.save(
                    PageChange.Interest(
                        id,
                        isNew = false,
                        picked.input(title.words, line.words, interest.productId.takeIf { keepsProduct }),
                    ),
                    typed,
                )
            }
        },
        onRemove = { pages.save(PageChange.Remove(id, PageSection.Interests), work = PageWork.Remove) },
    ) {
        KindPicker(kind) { kind = it }
        PageField(title, pages, PageLimits.INTEREST, label = stringResource(R.string.people_interest_name))
        PageField(line, pages, PageLimits.INTEREST_LINE, label = stringResource(R.string.people_interest_by))
        Column {
            SwitchLine(stringResource(R.string.people_on_your_page), interest.isShown, pages.rowProblems[sheet.id]) {
                show(it, isOnProductPage = it && interest.isOnProductPage, row = sheet.id)
            }
            if (product != null && interest.isShown) {
                val row = "${sheet.id}:product"
                SwitchLine(
                    stringResource(R.string.people_on_product_page, product.name),
                    interest.isOnProductPage,
                    pages.rowProblems[row],
                ) { show(isShown = true, it, row) }
            }
        }
    }
}

private fun InterestKind.input(
    title: String,
    line: String?,
    productId: UUID?,
) = PageInterestInput(
    title = title,
    verb = PageInterestInput.Verb.entries.first { it.value == value },
    line = line?.ifEmpty { null },
    productId = productId,
)

/** What someone does with the thing they like: six across, each its mark over its word. */
@Composable
internal fun KindPicker(
    picked: InterestKind?,
    onPick: (InterestKind) -> Unit,
) = FlowRow(Modifier.fillMaxWidth().selectableGroup(), maxItemsInEachRow = if (isLargeText()) 3 else InterestKind.entries.size) {
    InterestKind.entries.forEach { kind ->
        val isPicked = kind == picked
        val ink = if (isPicked) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant
        Column(
            Modifier
                .weight(1f)
                .clip(RoundedCornerShape(ZoonkRadius.lg))
                .background(if (isPicked) MaterialTheme.zoonk.selectedTint else Color.Transparent)
                .selectable(isPicked, role = Role.RadioButton) { onPick(kind) }
                .padding(vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            MarkIcon(kind.icon, tint = ink)
            Text(stringResource(kind.label), color = ink, maxLines = 1, style = MaterialTheme.typography.labelMedium)
        }
    }
}

/** Anything typed, or something they already told us. The sheet stays, so several go on in a row. */
@Composable
internal fun AddInterestSheet(
    page: OwnPage,
    pages: OwnPageViewModel,
    app: AppContainer,
) {
    var kind by rememberSaveable { mutableStateOf(InterestKind.Read) }
    val typed = rememberTextFieldState()

    fun add(
        title: String,
        kind: InterestKind,
        line: String? = null,
        productId: UUID? = null,
        isTyped: Boolean = false,
    ) {
        val id = UUID.randomUUID()
        pages.change(
            PageChange.Interest(id, isNew = true, kind.input(title, line, productId)),
            edit = { current ->
                if (current.interests.any { it.id == id }) {
                    current
                } else {
                    current.copy(
                        interests =
                            current.interests + kind.added(id, title, line, productId),
                    )
                }
            },
            typed = if (isTyped) listOf(title) else emptyList(),
        )
    }
    // What didn't save comes back to its field, unless they're typing the next one.
    ActOn(pages.unsavedInterest) { if (typed.words.isEmpty()) typed.setTextAndPlaceCursorAtEnd(it) }

    val addTyped = {
        val title = typed.words
        if (title.isNotEmpty()) {
            typed.clearText()
            add(title, kind, isTyped = true)
        }
    }

    TitledSheet(stringResource(R.string.people_add_interest), onDismiss = pages::close) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            KindPicker(kind) { kind = it }
            AddField(isReady = typed.words.isNotEmpty(), isBusy = false, onAdd = addTyped) { modifier ->
                PageField(
                    typed,
                    pages,
                    PageLimits.INTEREST,
                    modifier,
                    spoken = stringResource(kind.label),
                    placeholder = stringResource(kind.example),
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Done),
                    onDone = addTyped,
                )
            }
            if (kind == InterestKind.Use) {
                FoundProducts(typed.words, app) { product ->
                    typed.clearText()
                    add(product.name, InterestKind.Use, product.brandName, product.id)
                }
            }
        }
        pages.problem?.let { InlineFailure(stringResource(it.words)) }
        Told(page, app, onAdd = { title, told -> add(title, told) }) { id ->
            pages.change(
                PageChange.Remove(id, PageSection.Interests),
                edit = { current -> current.copy(interests = current.interests.filter { it.id != id }) },
            )
        }
    }
}

private fun InterestKind.added(
    id: UUID,
    title: String,
    line: String?,
    productId: UUID?,
) = OwnInterest(
    id = id,
    line = line,
    product = null,
    title = title,
    verb = OwnInterest.Verb.entries.first { it.value == value },
    isOnProductPage = false,
    isShown = true,
    productId = productId,
)

/** The products we know by that name, so the page of one can show who uses it. */
@Composable
private fun FoundProducts(
    words: String,
    app: AppContainer,
    onPick: (CatalogSearchResponseProductsInner) -> Unit,
) {
    val settled = settledWords(words)
    if (settled.isEmpty()) return
    val found by app.catalog.search[CatalogQuery(currentLocale().language, settled)].collectShown()
    val products =
        found.value
            ?.products
            .orEmpty()
            .takeIf { settled == words }
            .orEmpty()
    if (products.isEmpty()) return
    FoundPanel {
        products.forEachIndexed { index, product ->
            if (index > 0) ListDivider()
            ListRow(
                headline = { Text(product.name) },
                onClick = { onPick(product) },
                leading = { ProductMark(product.name, image = null, size = companyMarkSize(24.dp)) },
                meta = { Text(product.brandName, style = MaterialTheme.typography.bodySmall) },
                chevron = false,
            )
        }
    }
}

/** What they told us before, for them alone until they press it. Nothing shows until there's something. */
@Composable
private fun Told(
    page: OwnPage,
    app: AppContainer,
    onAdd: (String, InterestKind) -> Unit,
    onRemove: (UUID) -> Unit,
) {
    val read by app.ownPage.interestSuggestions.collectShown()
    // What's on the page already as the sheet opens has nothing to offer, and what's added from here stays to be taken back.
    var offered by rememberSaveable { mutableStateOf<List<String>?>(null) }
    val suggestions = read.value ?: return
    LaunchedEffect(suggestions) { if (offered == null) offered = suggestions.filter { !it.isOnPage }.map { it.key } }
    val shown = suggestions.filter { it.key in offered.orEmpty() && InterestKind.of(it.verb.value) != null }
    if (shown.isEmpty()) return

    Column(verticalArrangement = Arrangement.spacedBy(SECTION_TITLE_GAP)) {
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            SectionHeader(stringResource(R.string.people_told))
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                MarkIcon(R.drawable.ic_lock, size = 16.dp, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(
                    stringResource(R.string.people_only_you),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            shown.forEachIndexed { index, suggestion ->
                val kind = InterestKind.of(suggestion.verb.value) ?: return@forEachIndexed
                val added = page.interests.firstOrNull { interestKey(it.verb.value, it.title) == suggestion.key }
                if (index > 0) ListDivider()
                ListRow(
                    headline = { Text(suggestion.title) },
                    modifier = Modifier.semantics { selected = added != null },
                    onClick = { if (added == null) onAdd(suggestion.title, kind) else onRemove(added.id) },
                    leading = { MarkIcon(kind.icon, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
                    trailing = { if (added == null) ListRowPlus() else DoneMark() },
                )
            }
        }
    }
}

private val InterestSuggestion.key get() = interestKey(verb.value, title)

private fun interestKey(
    verb: String,
    title: String,
) = "$verb:${title.trim().lowercase()}"
