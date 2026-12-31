package com.zoonk.android.feature.people

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.TrackShown
import com.zoonk.android.feature.social.linkIcon
import com.zoonk.android.feature.subscription.SubscribeButton
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.api.models.NewPageLink
import com.zoonk.api.models.OwnAddresses
import com.zoonk.api.models.OwnLink
import com.zoonk.api.models.OwnPage
import com.zoonk.api.models.PageDetailsInput
import kotlinx.coroutines.launch
import retrofit2.create
import java.net.URI
import java.util.UUID

/** What's at the top of one's own page. Each address is saved as it's added, so one never waits for the rest of the sheet. */
@Composable
internal fun DetailsSheet(
    page: OwnPage,
    pages: OwnPageViewModel,
    navigate: (AppRoute) -> Unit,
) {
    val line = rememberTextFieldState(page.line.orEmpty())
    val place = rememberTextFieldState(page.place.orEmpty())
    val contact = rememberTextFieldState(page.contact.orEmpty())
    val contactValue = contactOf(contact.words)

    EditSheet(
        title = stringResource(R.string.people_edit_page),
        pages = pages,
        isReady = contactValue != null,
        onSave = {
            pages.save(
                PageChange.Details(PageDetailsInput(contact = contactValue, line = line.words, place = place.words)),
                listOf(line.words, place.words, contactValue),
            )
        },
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            PersonPhoto(page.name, page.ownPhoto, 64.dp)
            OutlinedButton(onClick = { pages.openOver(PageSheet.Photo) }) {
                val needsOne = page.photoState == OwnPage.PhotoState.NEEDS_UPLOAD
                Text(stringResource(if (needsOne) R.string.people_choose_photo else R.string.people_change_photo))
            }
        }
        ListRow(
            headline = { Text(page.name.ifBlank { stringResource(R.string.people_name_and_username) }) },
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            onClick = { navigate(AppRoute.Profile) },
            headlineStyle = MaterialTheme.typography.titleMedium,
            supporting = listRowDescription(page.username?.let { "@$it" }),
        )
        PageField(line, pages, PageLimits.LINE, label = stringResource(R.string.people_line), minLines = 2)
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            PageField(
                place,
                pages,
                PageLimits.PLACE,
                label = stringResource(R.string.people_lives),
                placeholder = stringResource(R.string.people_lives_example),
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
            )
            if (page.place != null) {
                SwitchLine(
                    stringResource(R.string.people_on_your_page),
                    page.showsPlace,
                    problem = pages.rowProblems[PageRow.PLACE],
                ) { pages.showPlace(it, typed = listOf(page.place)) }
            }
        }
        LinksField(page, pages)
        if (page.addresses?.siteState == OwnAddresses.SiteState.READY) {
            PageField(
                contact,
                pages,
                PageLimits.CONTACT,
                label = stringResource(R.string.people_contact),
                placeholder = stringResource(R.string.people_contact_example),
                isWrong = contactValue == null,
                value = contactValue,
                keyboardOptions = addressKeyboard(KeyboardType.Email),
            )
        }
    }
}

/** An email as it is, and anything else as a web address. Null when it's neither. */
private fun contactOf(typed: String): String? = if (typed.isEmpty() || isEmail(typed)) typed else webAddress(typed)

internal fun isEmail(contact: String): Boolean = EMAIL.matches(contact)

@Composable
private fun LinksField(
    page: OwnPage,
    pages: OwnPageViewModel,
) = FieldGroup(stringResource(R.string.people_links)) {
    val typed = rememberTextFieldState()
    val url = webAddress(typed.words)
    val add = {
        if (url != null && pages.saving == null) {
            val id = UUID.randomUUID()
            pages.save(PageChange.NewLink(NewPageLink(url = URI.create(url), id = id)), listOf(url), closes = false)
        }
    }
    // The field empties once what it says is on the page.
    LaunchedEffect(page.links.size) { if (page.links.any { it.url == url }) typed.clearText() }

    if (page.links.isNotEmpty()) {
        Column {
            page.links.forEachIndexed { index, link ->
                if (index > 0) ListDivider(Modifier.bleed(LIST_ITEM_INSET))
                LinkRow(link, pages)
            }
        }
    }
    if (page.links.size < PageLimits.LINKS) {
        AddField(isReady = url != null, isBusy = false, onAdd = add) { modifier ->
            PageField(
                typed,
                pages,
                PageLimits.URL,
                modifier,
                spoken = stringResource(R.string.people_links),
                placeholder = "linkedin.com/in/…",
                value = url,
                keyboardOptions = addressKeyboard(action = ImeAction.Done),
                onDone = add,
            )
        }
    }
}

@Composable
private fun LinkRow(
    link: OwnLink,
    pages: OwnPageViewModel,
) = Column {
    LinkLine(link, pages)
    RowProblem(pages.rowProblems[link.id.toString()])
}

@Composable
private fun LinkLine(
    link: OwnLink,
    pages: OwnPageViewModel,
) = Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
    val address = addressLabel(link.url)
    MarkIcon(linkIcon(link.url), tint = MaterialTheme.colorScheme.onSurfaceVariant)
    Text(
        address,
        Modifier.weight(1f).padding(vertical = 10.dp),
        style = MaterialTheme.typography.titleSmall,
    )
    RowSwitch(address, link.isShown) { pages.show(PageSection.Links, link.id, it) }
    IconButton(
        onClick = {
            pages.change(
                PageChange.Remove(link.id, PageSection.Links),
                edit = { current -> current.copy(links = current.links.filter { it.id != link.id }) },
                row = link.id.toString(),
            )
        },
    ) {
        Icon(
            painterResource(R.drawable.ic_close),
            contentDescription = stringResource(R.string.people_remove_named, address),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

/** One's photo, as big as it takes to judge it: already upright and cut to its face. */
@Composable
internal fun PhotoSheet(
    page: OwnPage,
    pages: OwnPageViewModel,
) {
    val library = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> uri?.let(pages::savePhoto) }
    val hasPhoto = page.photoState != OwnPage.PhotoState.NEEDS_UPLOAD

    TitledSheet(
        stringResource(R.string.people_your_photo),
        onDismiss = pages::close,
        footer = {
            SheetFooter(failure = pages.problem?.let { stringResource(it.words) }) {
                Button(
                    onClick = { library.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                    modifier = Modifier.fillMaxWidth(),
                    enabled = pages.saving != PageWork.Remove,
                    busy = pages.saving == PageWork.Save,
                    size = ButtonSize.Large,
                ) { Text(stringResource(if (hasPhoto) R.string.people_picture_change else R.string.people_choose_photo)) }
                if (hasPhoto) {
                    OutlinedButton(
                        onClick = { pages.save(PageChange.Picture(file = null), work = PageWork.Remove, closes = false) },
                        modifier = Modifier.fillMaxWidth(),
                        enabled = pages.saving != PageWork.Save,
                        busy = pages.saving == PageWork.Remove,
                        size = ButtonSize.Large,
                    ) { Text(stringResource(R.string.people_remove)) }
                }
            }
        },
    ) {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { PersonPhoto(page.name, page.ownPhoto, PHOTO) }
        if (hasPhoto) {
            SwitchLine(
                stringResource(R.string.people_on_your_page),
                page.photoState == OwnPage.PhotoState.SHOWN,
                problem = pages.rowProblems[PageRow.PHOTO],
                onChange = pages::showPhoto,
            )
        }
    }
}

/** An address of their own, before the subscription it takes. */
@Composable
internal fun AddressSheet(
    page: OwnPage,
    pages: OwnPageViewModel,
    onSubscribe: () -> Unit,
) = TitledSheet(
    page.addresses?.site?.label ?: stringResource(R.string.people_own_address),
    onDismiss = pages::close,
    mark = { MarkIcon(R.drawable.ic_language, size = 32.dp, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
    line = stringResource(R.string.account_with_subscription),
    footer = {
        TrackShown(AnalyticsEvent.SubscriptionGateShown)
        SheetFooter(failure = null) {
            SubscribeButton(
                onClick = {
                    pages.close()
                    onSubscribe()
                },
                modifier = Modifier.fillMaxWidth(),
                size = ButtonSize.Large,
            )
        }
    },
) {}

/** The file that fills the page, and where LinkedIn keeps one. */
@Composable
internal fun CvSheet(pages: OwnPageViewModel) {
    val files = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> uri?.let(pages::readCv) }
    TitledSheet(stringResource(R.string.people_add_cv), onDismiss = pages::close) {
        val shape = RoundedCornerShape(ZoonkRadius.xl)
        Column(
            Modifier
                .fillMaxWidth()
                .clip(shape)
                .dashedBorder(1.dp, MaterialTheme.colorScheme.outline, shape)
                .clickable(role = Role.Button) { files.launch(CV_TYPES) }
                .padding(horizontal = 24.dp, vertical = 48.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            MarkIcon(R.drawable.ic_description, size = 32.dp, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(
                stringResource(R.string.people_cv_choose),
                Modifier.padding(top = 12.dp),
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
            )
            Text(
                stringResource(R.string.people_cv_kinds),
                Modifier.padding(top = 4.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

private val CV_TYPES = arrayOf("application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
private val EMAIL = Regex("[^\\s@]+@[^\\s@]+\\.[^\\s@]+")
private val PHOTO = 224.dp
