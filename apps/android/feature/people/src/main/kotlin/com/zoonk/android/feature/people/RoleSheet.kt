package com.zoonk.android.feature.people

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.brands.BrandList
import com.zoonk.android.feature.brands.BrandMark
import com.zoonk.android.feature.brands.mark
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.LinkLabel
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.BrandSummary
import com.zoonk.api.models.OwnPage
import com.zoonk.api.models.OwnPlace
import com.zoonk.api.models.OwnRole
import com.zoonk.api.models.PageRoleInput
import com.zoonk.api.models.ProfileBrand
import kotlinx.coroutines.delay
import java.util.UUID
import kotlin.time.Duration.Companion.milliseconds

/** One job or school: who, what, when, and whether people see it. The same fields hold either; only their names change. */
@Composable
internal fun RoleSheet(
    sheet: PageSheet.Role,
    page: OwnPage,
    pages: OwnPageViewModel,
    app: AppContainer,
    navigate: (AppRoute) -> Unit,
) {
    val id = UUID.fromString(sheet.id)
    // Its switch and its proof change what the page has while the sheet stays open.
    val place = page.experience.firstOrNull { place -> place.roles.any { it.id == id } }
    val role = place?.roles?.firstOrNull { it.id == id }
    if (role == null && !sheet.isNew) {
        LaunchedEffect(Unit) { pages.close() }
        return
    }

    var isSchool by rememberSaveable { mutableStateOf(if (place == null) sheet.isSchool else place.kind == OwnPlace.Kind.SCHOOL) }
    val title = rememberTextFieldState(role?.title.orEmpty())
    val name = rememberTextFieldState(role?.placeName.orEmpty())
    val line = rememberTextFieldState(role?.line.orEmpty())
    var company by rememberSaveable(stateSaver = PickedCompany.Saver) { mutableStateOf(role?.picked(place.brand)) }
    val started = rememberTypedDate(role?.started)
    val ended = rememberTypedDate(role?.ended)
    var pickedCurrent by rememberSaveable { mutableStateOf(role?.isCurrent) }
    val hadCurrentJob =
        rememberSaveable { page.experience.any { place -> place.kind == OwnPlace.Kind.WORK && place.roles.any { it.isCurrent } } }
    val isCurrent = pickedCurrent ?: (!isSchool && !hadCurrentJob)

    val from = started.date
    val to = ended.date.takeUnless { isCurrent }
    val isBackwards = from != null && to != null && from.months(missing = 1) > to.months(missing = 12)
    val hasDates = !started.isInvalid && (isCurrent || !ended.isInvalid) && !isBackwards
    val typed = listOf(title.words, name.words, line.words)

    EditSheet(
        title =
            stringResource(
                when {
                    sheet.isNew -> if (isSchool) R.string.people_add_school else R.string.people_add_job
                    isSchool -> R.string.people_edit_school
                    else -> R.string.people_edit_job
                },
            ),
        pages = pages,
        isReady = title.words.isNotEmpty() && name.words.isNotEmpty() && hasDates,
        onSave = {
            val input =
                PageRoleInput(
                    isCurrent = isCurrent,
                    kind = if (isSchool) PageRoleInput.Kind.SCHOOL else PageRoleInput.Kind.WORK,
                    placeName = name.words,
                    title = title.words,
                    ended = to,
                    line = line.words.ifEmpty { null },
                    organizationId = company?.id,
                    started = from,
                )
            pages.save(PageChange.Role(id, isNew = role == null, input), typed)
        },
        onRemove = role?.let { { pages.save(PageChange.Remove(id, PageSection.Roles), work = PageWork.Remove) } },
    ) {
        if (sheet.isNew) {
            Row(Modifier.selectableGroup(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PlaceKind(R.string.people_kind_work, R.drawable.ic_work, !isSchool) { isSchool = false }
                PlaceKind(R.string.people_kind_school, R.drawable.ic_school, isSchool) { isSchool = true }
            }
        }
        PageField(
            title,
            pages,
            PageLimits.ROLE_TITLE,
            label = stringResource(if (isSchool) R.string.people_studied else R.string.people_job_title),
        )
        CompanyField(name, company, isSchool, pages, app, navigate) { company = it }
        DateField(stringResource(R.string.people_start), started)
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            DateField(stringResource(R.string.people_end), ended, instead = stringResource(R.string.people_now).takeIf { isCurrent })
            if (isBackwards) InlineFailure(stringResource(R.string.people_backwards))
            SwitchLine(stringResource(if (isSchool) R.string.people_school_current else R.string.people_job_current), isCurrent) {
                pickedCurrent = it
            }
        }
        PageField(
            line,
            pages,
            PageLimits.ROLE_LINE,
            label =
                stringResource(
                    when {
                        isSchool -> R.string.people_more_about
                        isCurrent -> R.string.people_job_line
                        else -> R.string.people_job_past_line
                    },
                ),
            minLines = 3,
        )
        if (role != null) {
            SwitchLine(stringResource(R.string.people_on_your_page), role.isShown, pages.rowProblems[sheet.id]) {
                pages.show(PageSection.Roles, id, it, typed)
            }
            if (!isSchool && role.organizationId == company?.id) RoleProof(place.name, role, app)
        }
    }
}

/** One of two kinds of thing to add, half the sheet each. */
@Composable
private fun RowScope.PlaceKind(
    @StringRes label: Int,
    @DrawableRes icon: Int,
    isPicked: Boolean,
    onPick: () -> Unit,
) {
    val shape = RoundedCornerShape(ZoonkRadius.lg)
    val ink = if (isPicked) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant
    Row(
        Modifier
            .weight(1f)
            .clip(shape)
            .then(
                if (isPicked) {
                    Modifier.background(MaterialTheme.zoonk.selectedTint)
                } else {
                    Modifier.border(1.dp, MaterialTheme.colorScheme.outline, shape)
                },
            ).selectable(isPicked, role = Role.RadioButton, onClick = onPick)
            .heightIn(min = 44.dp)
            .padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        MarkIcon(icon, size = 20.dp, tint = ink)
        Text(stringResource(label), color = ink, style = MaterialTheme.typography.labelLarge)
    }
}

private fun OwnRole.picked(brand: ProfileBrand?): PickedCompany? =
    organizationId?.let { PickedCompany(it, brand?.name, brand?.slug, brand?.logo, brand?.color) }

/** The company or the school they picked, whose logo and page the row then has. */
internal data class PickedCompany(
    val id: UUID,
    /** Null while its own page isn't known. */
    val name: String?,
    val slug: String?,
    val logo: String?,
    val color: String?,
) {
    companion object {
        val Saver =
            listSaver<PickedCompany?, String?>(
                save = { it?.run { listOf(id.toString(), name, slug, logo, color) }.orEmpty() },
                restore = { saved ->
                    saved.firstOrNull()?.let { PickedCompany(UUID.fromString(it), saved[1], saved[2], saved[3], saved[4]) }
                },
            )
    }
}

/** A name as they type it, with the companies and schools we know by it to pick from. */
@Composable
private fun CompanyField(
    name: TextFieldState,
    picked: PickedCompany?,
    isSchool: Boolean,
    pages: OwnPageViewModel,
    app: AppContainer,
    navigate: (AppRoute) -> Unit,
    onPick: (PickedCompany?) -> Unit,
) {
    var isTyping by rememberSaveable { mutableStateOf(false) }
    // The name they entered goes with what was picked: another name is another company.
    var pickedName by rememberSaveable { mutableStateOf(name.words) }
    LaunchedEffect(name.words) {
        if (name.words != pickedName) {
            pickedName = name.words
            isTyping = true
            if (picked != null) onPick(null)
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        PageField(
            name,
            pages,
            PageLimits.PLACE_NAME,
            label = stringResource(if (isSchool) R.string.people_school else R.string.people_company),
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
        )
        if (picked != null) {
            PickedCompanyRow(picked, isSchool, navigate) {
                isTyping = false
                onPick(null)
            }
        } else if (isTyping) {
            FoundCompanies(name.words, app) { brand ->
                pickedName = brand.name
                isTyping = false
                name.setTextAndPlaceCursorAtEnd(brand.name)
                onPick(PickedCompany(brand.id, brand.name, brand.slug, brand.logo, brand.color))
            }
        }
    }
}

@Composable
private fun PickedCompanyRow(
    company: PickedCompany,
    isSchool: Boolean,
    navigate: (AppRoute) -> Unit,
    onLetGo: () -> Unit,
) = FlowRow(
    Modifier.fillMaxWidth(),
    horizontalArrangement = Arrangement.SpaceBetween,
    itemVerticalAlignment = Alignment.CenterVertically,
) {
    if (company.name != null && company.slug != null) {
        Row(
            Modifier
                .clip(RoundedCornerShape(ZoonkRadius.sm))
                .clickable(role = Role.Button) { navigate(AppRoute.Brand(company.slug)) }
                .padding(vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CompanyMark(BrandMark(company.name, company.logo, company.color), size = companyMarkSize(24.dp))
            LinkLabel(company.name, style = MaterialTheme.typography.bodyMedium)
        }
    }
    TextButton(onClick = onLetGo, size = ButtonSize.Small, edge = ButtonEdge.End) {
        Text(stringResource(if (isSchool) R.string.people_not_school else R.string.people_not_company))
    }
}

@Composable
private fun FoundCompanies(
    words: String,
    app: AppContainer,
    onPick: (BrandSummary) -> Unit,
) {
    val settled = settledWords(words)
    if (settled.isEmpty()) return
    val found by app.brands.suggested[BrandList(currentLocale().language, settled)].collectShown()
    // Nothing until it's for this very name.
    val brands =
        found.value
            .orEmpty()
            .takeIf { settled == words }
            .orEmpty()
    if (brands.isEmpty()) return
    FoundPanel {
        brands.forEachIndexed { index, brand ->
            if (index > 0) ListDivider()
            ListRow(
                headline = { Text(brand.name) },
                onClick = { onPick(brand) },
                leading = { CompanyMark(brand.mark, size = companyMarkSize(24.dp)) },
                supporting = listRowDescription(brand.domain),
                chevron = false,
            )
        }
    }
}

/** What's typed once the typing pauses. */
@Composable
internal fun settledWords(words: String): String {
    var settled by remember { mutableStateOf("") }
    LaunchedEffect(words) {
        if (words.isNotEmpty()) delay(TYPING_PAUSE)
        settled = words
    }
    return settled
}

/** What we know by the name being typed, under its field. */
@Composable
internal fun FoundPanel(content: @Composable ColumnScope.() -> Unit) =
    Column(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(ZoonkRadius.xl))
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(ZoonkRadius.xl)),
        content = content,
    )

private val TYPING_PAUSE = 250.milliseconds
