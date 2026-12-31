package com.zoonk.android.feature.people

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.account.AccountFailure
import com.zoonk.android.feature.account.AccountStore
import com.zoonk.android.feature.account.UsernameChoice
import com.zoonk.android.feature.account.UsernameField
import com.zoonk.android.feature.social.linkName
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DateLeaf
import com.zoonk.android.ui.components.DateLeafSize
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.Switch
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.api.models.LearnerSummary
import com.zoonk.api.models.OwnAddresses
import com.zoonk.api.models.OwnPage
import com.zoonk.api.models.OwnPlace
import com.zoonk.api.models.PageDetailsInput
import com.zoonk.api.models.ProfileBelt
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import java.util.UUID

/** What's between a page and its public: an address, a look at all of it, and an age. */
@Composable
internal fun PublishSheet(
    page: OwnPage,
    pages: OwnPageViewModel,
    app: AppContainer,
    onWrongYear: () -> Unit,
) {
    // Whoever heard their day already hears it first.
    val heard = remember { page.adultOn?.toJavaLocalDate()?.takeIf { it > LocalDate.now() } }
    val day = pages.adultOn?.let(LocalDate::parse) ?: heard
    when {
        day != null -> NotYet(day, onDismiss = pages::close, onWrongYear)
        page.username == null || page.name.isBlank() -> UsernameStep(page, app, pages)
        else -> PublishStep(page, pages)
    }
}

/** Before publishing, for whoever left before the end of signing up: it asks for the same two. */
@Composable
private fun UsernameStep(
    page: OwnPage,
    app: AppContainer,
    pages: OwnPageViewModel,
) {
    val step = viewModel(key = "publish-username") { UsernameStepViewModel(app.account, app.ownPage, page, createSavedStateHandle()) }
    val failure =
        when (step.failure) {
            null, AccountFailure.UsernameTaken -> null
            AccountFailure.NameRefused -> stringResource(R.string.people_words_refused_try)
            else -> stringResource(R.string.people_save_failed)
        }
    TitledSheet(
        stringResource(R.string.people_address_choose),
        onDismiss = { if (!step.isSaving) pages.close() },
        footer = {
            SheetFooter(failure) {
                Button(
                    onClick = step::save,
                    modifier = Modifier.fillMaxWidth(),
                    enabled = step.canSave,
                    busy = step.isSaving,
                    size = ButtonSize.Large,
                ) { Text(stringResource(R.string.people_continue)) }
            }
        },
    ) {
        val summary by app.learnerSummary.summary.collectShown()
        if (page.name.isBlank()) {
            OutlinedTextField(
                state = step.name,
                modifier = Modifier.fillMaxWidth().semantics { contentType = ContentType.PersonFullName },
                label = stringResource(R.string.account_name),
                maxLength = NAME_MAX_LENGTH,
                lineLimits = TextFieldLineLimits.SingleLine,
                readOnly = step.isSaving,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Next),
            )
        }
        UsernameField(
            step.choice,
            hasPlus = summary.value?.tier == LearnerSummary.Tier.PLUS,
            readOnly = step.isSaving,
            onDone = step::save,
        )
    }
}

@OptIn(SavedStateHandleSaveableApi::class)
internal class UsernameStepViewModel(
    private val account: AccountStore,
    private val pages: OwnPageStore,
    page: OwnPage,
    handle: SavedStateHandle,
) : ViewModel() {
    var failure by mutableStateOf<AccountFailure?>(null)
        private set
    var isSaving by mutableStateOf(false)
        private set

    val name = handle.saveable(key = "name", saver = TextFieldState.Saver) { TextFieldState(page.name) }

    val choice =
        UsernameChoice(
            account,
            saved = page.username.orEmpty(),
            handle.saveable(key = "username", saver = TextFieldState.Saver) { TextFieldState(page.username.orEmpty()) },
            viewModelScope,
        ) { failure = null }

    val canSave get() = name.words.isNotEmpty() && choice.canSave

    /** The page is read again with its address, which goes on to the next step. */
    fun save() {
        if (isSaving || !canSave) return
        isSaving = true
        failure = null
        val username = choice.username
        viewModelScope.launch {
            val refused = account.saveProfile(name.words, username)
            if (refused == AccountFailure.UsernameTaken) choice.taken()
            if (refused == null) pages.page.refresh()
            failure = refused
            isSaving = false
        }
    }
}

/** Everything people will see, each with its switch, then the year only once. */
@Composable
private fun PublishStep(
    page: OwnPage,
    pages: OwnPageViewModel,
) {
    val language = currentLocale().language
    val year = rememberTextFieldState()
    var month by rememberSaveable { mutableStateOf<Int?>(null) }
    // A year they gave on another visit is asked about no more, only its month.
    val asksMonth = pages.asksMonth || page.ageNeeded == OwnPage.AgeNeeded.BIRTH_MONTH
    val asksAge = page.ageNeeded != null
    val isAnswered = !asksAge || (if (asksMonth) month != null else year.words.length == TypedDate.YEAR_LENGTH)

    TitledSheet(
        stringResource(R.string.people_will_see),
        onDismiss = pages::close,
        footer = {
            SheetFooter(
                failure =
                    pages.problem?.let {
                        stringResource(
                            if (it ==
                                PageOutcome.Failed
                            ) {
                                R.string.people_still_private
                            } else {
                                it.words
                            },
                        )
                    },
            ) {
                if (asksAge) BirthFields(asksMonth, year, month) { month = it }
                Button(
                    onClick = {
                        pages.publish(
                            birthYear = year.words.toIntOrNull(),
                            birthMonth = month,
                            language = language,
                        )
                    },
                    modifier = Modifier.fillMaxWidth(),
                    enabled = isAnswered,
                    busy = pages.isPublishing,
                    size = ButtonSize.Large,
                ) { Text(stringResource(R.string.people_publish)) }
            }
        },
    ) { WhatPeopleSee(page, pages) }
}

/** What a public page shows, changed as each switch moves. */
@Composable
internal fun SeenSheet(
    page: OwnPage,
    pages: OwnPageViewModel,
) = TitledSheet(
    stringResource(R.string.people_what_people_see),
    onDismiss = pages::close,
    footer = pages.problem?.let { problem -> { InlineFailure(stringResource(problem.words)) } },
) { WhatPeopleSee(page, pages) }

/** Their year, or the month for the one year that alone doesn't say, which they may be asked on another day. */
@Composable
private fun BirthFields(
    asksMonth: Boolean,
    year: TextFieldState,
    month: Int?,
    onMonth: (Int?) -> Unit,
) = Row(
    Modifier.fillMaxWidth(),
    horizontalArrangement = Arrangement.spacedBy(16.dp),
    verticalAlignment = Alignment.CenterVertically,
) {
    Column(Modifier.weight(1f)) {
        Text(
            stringResource(if (asksMonth) R.string.people_birth_month else R.string.people_birth_year),
            style = MaterialTheme.typography.titleSmall,
        )
        Text(
            stringResource(R.string.people_never_shown),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall,
        )
    }
    if (asksMonth) {
        MonthSelect(month, onMonth, Modifier.width(MONTH_WIDTH * glyphScale()))
    } else {
        YearField(year, isWrong = false, stringResource(R.string.people_year_example), Modifier.width(YEAR_WIDTH * glyphScale()))
    }
}

/** After a year that keeps the page private: the day that changes, on a page that's still theirs. */
@Composable
private fun NotYet(
    adultOn: LocalDate,
    onDismiss: () -> Unit,
    onWrongYear: () -> Unit,
) = TitledSheet(
    stringResource(R.string.people_not_yet),
    onDismiss,
    footer = {
        SheetFooter(failure = null) {
            Button(onClick = onDismiss, modifier = Modifier.fillMaxWidth(), size = ButtonSize.Large) {
                Text(stringResource(R.string.people_got_it))
            }
        }
    },
) {
    Row(horizontalArrangement = Arrangement.spacedBy(20.dp), verticalAlignment = Alignment.CenterVertically) {
        // Any other year than the leaf's own, so it always says which year it means.
        DateLeaf(adultOn, size = DateLeafSize.Page, today = adultOn.minusYears(1))
        Column {
            Text(stringResource(R.string.people_not_yet_line), style = MaterialTheme.typography.bodyLarge)
            // The first year they give stands, so a slip is ours to clear. The form takes the sheet's place.
            TextButton(
                onClick = {
                    onDismiss()
                    onWrongYear()
                },
                edge = ButtonEdge.Start,
                colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.onSurfaceVariant),
            ) { Text(stringResource(R.string.people_wrong_year)) }
        }
    }
}

/** Everything on the page, each thing with its switch. */
@Composable
private fun WhatPeopleSee(
    page: OwnPage,
    pages: OwnPageViewModel,
) {
    SeenGroup(stringResource(R.string.people_who_finds)) {
        SeenRow(stringResource(R.string.people_on_google), null, page.isSearchable, pages, PageRow.SEARCH) { isSearchable ->
            pages.change(
                PageChange.Details(PageDetailsInput(isSearchable = isSearchable)),
                edit = { it.copy(isSearchable = isSearchable) },
                row = PageRow.SEARCH,
            )
        }
    }
    BesideName(page, pages)
    val (schools, work) = page.experience.partition { it.kind == OwnPlace.Kind.SCHOOL }
    Shown(stringResource(R.string.people_tab_experience), work.flatMap { it.seen() }, pages, PageSection.Roles)
    Shown(stringResource(R.string.people_education), schools.flatMap { it.seen() }, pages, PageSection.Roles)
    Shown(
        stringResource(R.string.people_tab_projects),
        page.projects.map { SeenItem(it.id, it.title, null, it.isShown) },
        pages,
        PageSection.Projects,
    )
    Shown(
        stringResource(R.string.people_tab_skills),
        page.skills.map { SeenItem(it.id, it.facts.shownName(), it.facts.detail().ifEmpty { null }, it.isShown) },
        pages,
        PageSection.Skills,
    )
    Shown(
        stringResource(R.string.people_tab_interests),
        page.interests.map { SeenItem(it.id, it.title, it.line, it.isShown) },
        pages,
        PageSection.Interests,
    )
    Shown(
        stringResource(R.string.people_links),
        page.links.map { link ->
            val name = linkName(link.url)
            SeenItem(link.id, name, addressLabel(link.url).takeIf { it != name }, link.isShown)
        },
        pages,
        PageSection.Links,
    )
}

private fun OwnPlace.seen() = roles.map { SeenItem(it.id, it.title, name, it.isShown) }

private class SeenItem(
    val id: UUID,
    val title: String,
    val detail: String?,
    val isShown: Boolean,
)

@Composable
private fun Shown(
    title: String,
    items: List<SeenItem>,
    pages: OwnPageViewModel,
    section: PageSection,
) {
    if (items.isEmpty()) return
    SeenGroup(title) {
        items.forEachIndexed { index, item ->
            if (index > 0) ListDivider()
            SeenRow(item.title, item.detail, item.isShown, pages, row = item.id.toString()) { pages.show(section, item.id, it) }
        }
    }
}

/** What's at the top: their photo, belt and city, and how people reach them on their own site. */
@Composable
private fun BesideName(
    page: OwnPage,
    pages: OwnPageViewModel,
) {
    val place = page.place
    val hasPhoto = page.photoState != OwnPage.PhotoState.NEEDS_UPLOAD
    val belt = page.belt?.takeIf { it.color != ProfileBelt.Color.UNKNOWN_DEFAULT_OPEN_API }
    // Nobody sees it anywhere else.
    val contact = page.contact?.takeIf { page.addresses?.siteState == OwnAddresses.SiteState.READY }
    if (!hasPhoto && belt == null && place == null && contact == null) return

    SeenGroup(stringResource(R.string.people_beside_name)) {
        if (hasPhoto) {
            SeenRow(
                stringResource(R.string.people_your_photo),
                null,
                page.photoState == OwnPage.PhotoState.SHOWN,
                pages,
                PageRow.PHOTO,
                onChange = pages::showPhoto,
            )
        }
        if (belt != null) {
            if (hasPhoto) ListDivider()
            SeenRow(stringResource(R.string.people_your_belt), beltName(belt), page.showsBelt, pages, PageRow.BELT) { showsBelt ->
                pages.change(
                    PageChange.Details(PageDetailsInput(showsBelt = showsBelt)),
                    edit = { it.copy(showsBelt = showsBelt) },
                    row = PageRow.BELT,
                )
            }
        }
        if (place != null) {
            if (hasPhoto || belt != null) ListDivider()
            SeenRow(stringResource(R.string.people_lives), place, page.showsPlace, pages, PageRow.PLACE) { pages.showPlace(it) }
        }
        if (contact != null) {
            if (hasPhoto || belt != null || place != null) ListDivider()
            // It has no switch: it goes away where it's written.
            ListRow(
                headline = { Text(stringResource(if (isEmail(contact)) R.string.people_contact_email else R.string.people_contact)) },
                onClick = { pages.openOver(PageSheet.Details) },
                supporting = listRowDescription(addressLabel(contact)),
            )
        }
    }
}

@Composable
private fun SeenGroup(
    title: String,
    rows: @Composable ColumnScope.() -> Unit,
) = Column {
    SectionHeader(title)
    Column(Modifier.bleed(LIST_ITEM_INSET), content = rows)
}

/** Whole words, with where it was under them, however long either is. */
@Composable
private fun SeenRow(
    title: String,
    detail: String?,
    isOn: Boolean,
    pages: OwnPageViewModel,
    row: String,
    onChange: (Boolean) -> Unit,
) {
    val problem = pages.rowProblems[row]
    val intoView = remember { BringIntoViewRequester() }
    // Publish may stop on one that's out of sight in a long sheet.
    val isFirst = problem != null && row == pages.rowProblems.keys.first()
    LaunchedEffect(isFirst, pages.problem) {
        if (!isFirst) return@LaunchedEffect
        // What's said over Publish takes its room first.
        withFrameNanos {}
        intoView.bringIntoView()
    }

    ListRow(
        headline = { Text(title, color = if (isOn) Color.Unspecified else MaterialTheme.colorScheme.onSurfaceVariant) },
        modifier =
            Modifier
                .bringIntoViewRequester(intoView)
                // What's going public is what they saw as they pressed Publish.
                .toggleable(value = isOn, enabled = pages.saving == null, role = Role.Switch, onValueChange = onChange),
        supporting =
            if (detail == null && problem == null) {
                null
            } else {
                {
                    Column {
                        detail?.let { Text(it) }
                        RowProblem(problem, LocalTextStyle.current)
                    }
                }
            },
        trailing = { Switch(checked = isOn, onCheckedChange = null) },
    )
}

/** `@zoonk/auth/name-rules`. */
private const val NAME_MAX_LENGTH = 150

private val YEAR_WIDTH = 104.dp
private val MONTH_WIDTH = 152.dp
