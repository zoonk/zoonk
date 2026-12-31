package com.zoonk.android.feature.people

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.core.content.edit
import androidx.core.graphics.get
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.openWebPage
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.brands.FACT_ICON
import com.zoonk.android.feature.brands.FACT_ROOM
import com.zoonk.android.feature.brands.MenuItem
import com.zoonk.android.feature.brands.ProfileHeader
import com.zoonk.android.feature.brands.ProfilePage
import com.zoonk.android.feature.brands.SocialLinks
import com.zoonk.android.feature.brands.wide
import com.zoonk.android.feature.onboarding.start.picked
import com.zoonk.android.feature.stages.WhileShown
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.navigation.PageStep
import com.zoonk.android.navigation.PersonTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.CountTab
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.GenerationWait
import com.zoonk.android.ui.components.LinkText
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.OnFirstLine
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.components.statusLink
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.LearnerSummary
import com.zoonk.api.models.OwnAddresses
import com.zoonk.api.models.OwnPage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.time.Duration.Companion.seconds

/** The learner's own page as it's shown now: what's saved, with what's on its way over it. */
@Composable
internal fun OwnPageStore.collectPage(): LoadState<OwnPage> {
    val saved by page.collectShown()
    val edits by edits.collectAsStateWithLifecycle()
    return (saved as? LoadState.Loaded)?.let { LoadState.Loaded(edits.fold(it.value) { page, pending -> pending.edit(page) }) } ?: saved
}

/** One's own page: the same page others see, where each thing opens to change it. */
@Composable
internal fun OwnPageScreen(
    route: AppRoute.Person,
    app: AppContainer,
    navigator: AppNavigator,
) {
    OwnPageFrame(app, navigator) { page, pages ->
        OpenAsked(route, page, pages)
        OwnPageContent(page, pages, app, navigator, route.tab)
    }
}

/** The learner's page as it's read, with the sheets that change it over whatever [content] shows of it. */
@Composable
internal fun OwnPageFrame(
    app: AppContainer,
    navigator: AppNavigator,
    content: @Composable (OwnPage, OwnPageViewModel) -> Unit,
) {
    val state = app.ownPage.collectPage()
    val scope = rememberCoroutineScope()
    val pages = rememberOwnPage(app)

    ResourceScaffold(
        state,
        onBack = { navigator.back() },
        onRetry = { scope.launch { app.ownPage.page.refresh() } },
        onGoHome = { navigator.showRoot(AppTab.Learn) },
    ) { page ->
        content(page, pages)
        OwnPageSheets(page, pages, app, navigator)
    }
}

/** Its sheets and saves, with what they say where no sheet can. */
@Composable
internal fun rememberOwnPage(app: AppContainer): OwnPageViewModel {
    val resolver = LocalContext.current.applicationContext.contentResolver
    val pages =
        viewModel(key = "own-page") {
            OwnPageViewModel(app.ownPage, app.onboarding.generations, createSavedStateHandle()) { resolver.picked(it) }
        }
    VisitOf(pages.visit)
    ActOn(pages.refusal) { app.snackbars.show(it.words) }
    ActOn(pages.reviewAsked) { app.snackbars.show(R.string.people_review_thanks) }
    ActOn(pages.cvProblem) {
        app.snackbars.show(
            when (it) {
                CvProblem.Nothing -> R.string.people_cv_nothing
                CvProblem.Limited -> R.string.people_cv_limited
                CvProblem.Failed -> R.string.people_cv_failed
            },
        )
    }
    return pages
}

/** What a step of theirs somewhere else, or a link, asks this page to open, once. */
@Composable
private fun OpenAsked(
    route: AppRoute.Person,
    page: OwnPage,
    pages: OwnPageViewModel,
) {
    var isAnswered by rememberSaveable { mutableStateOf(false) }
    if (isAnswered) return
    LaunchedEffect(Unit) {
        isAnswered = true
        val sheet =
            when (route.step) {
                PageStep.Work -> PageSheet.Role(PageSheet.newId(), isNew = true)
                PageStep.Line -> PageSheet.Details
                PageStep.Photo -> PageSheet.Photo
                PageStep.Publish -> PageSheet.Publish.takeIf { page.state == OwnPage.State.PRIVATE }
                null -> route.skillId?.let { PageSheet.Skill(it, isNew = false) }
            }
        sheet?.let(pages::open)
    }
}

@Composable
private fun OwnPageContent(
    page: OwnPage,
    pages: OwnPageViewModel,
    app: AppContainer,
    navigator: AppNavigator,
    opensOn: PersonTab?,
) {
    var tab by rememberSaveable { mutableStateOf(opensOn ?: PersonTab.Experience) }
    val isPublic = page.state == OwnPage.State.PUBLIC
    val isUnbegun = page.isUnbegun
    page.cvGenerationId?.let { LaunchedEffect(it) { pages.followCv(it) } }
    val isReadingCv = pages.isSendingCv || pages.cvRun != null

    // A place's own mark comes once it's found.
    WhileShown(active = page.experience.any { place -> place.roles.any { it.isFindingBrand } }) {
        while (true) {
            delay(CHECK_BRANDS)
            app.ownPage.page.refresh()
        }
    }

    ProfilePage(
        name = page.name.ifBlank { stringResource(R.string.people_your_page) },
        tabs =
            PersonTab.entries.map { each ->
                // Where nobody would think to look: what they learned here is there already.
                CountTab(each.label(), page.skills.size.takeIf { each == PersonTab.Skills && isUnbegun && it > 0 })
            },
        tab = tab.ordinal,
        onTab = { tab = PersonTab.entries[it] },
        onBack = { navigator.back() },
        follow = { OwnActions(isPublic, pages) },
        menu = { OwnMenu(page, tab, pages, navigator) },
        header = { OwnHeader(page, pages, app, navigator) },
        columns = { if (tab == PersonTab.Projects && page.projects.isNotEmpty()) projectColumns(it) else 1 },
        bottomBar =
            if (isPublic || isReadingCv) {
                null
            } else {
                { TaskActions { main -> OwnBarAction(page, isUnbegun, pages, main) } }
            },
    ) { width ->
        when (tab) {
            PersonTab.Experience -> if (isReadingCv) wide(key = "cv") { CvWait(pages) } else ownExperience(page, pages, navigator::open)
            PersonTab.Projects -> ownProjects(page, projectColumns(width), pages, navigator::open)
            PersonTab.Skills -> ownSkills(page, pages)
            PersonTab.Interests -> ownInterests(page, pages)
        }
    }
}

/** Nothing they wrote or chose to show, so what they learned here counts once it's switched on. */
private val OwnPage.isUnbegun: Boolean
    get() =
        state == OwnPage.State.PRIVATE && listOfNotNull(contact, line, place).isEmpty() && experience.isEmpty() && interests.isEmpty() &&
            links.isEmpty() && projects.isEmpty() && skills.none { it.isShown || it.isTyped } && photoState != OwnPage.PhotoState.SHOWN

@Composable
private fun OwnActions(
    isPublic: Boolean,
    pages: OwnPageViewModel,
) {
    OutlinedButton(
        onClick = { pages.open(PageSheet.Details) },
        size = ButtonSize.Small,
        leadingIcon = { ButtonIcon(R.drawable.ic_edit) },
    ) { Text(stringResource(R.string.people_edit)) }
    if (isPublic) {
        Button(
            onClick = { pages.open(PageSheet.Share) },
            modifier = Modifier.padding(start = 8.dp),
            size = ButtonSize.Small,
            leadingIcon = { ButtonIcon(R.drawable.ic_share) },
        ) { Text(stringResource(R.string.people_share)) }
    }
}

@Composable
private fun OwnMenu(
    page: OwnPage,
    tab: PersonTab,
    pages: OwnPageViewModel,
    navigator: AppNavigator,
) {
    var isOpen by remember { mutableStateOf(false) }

    fun open(sheet: PageSheet) {
        isOpen = false
        pages.open(sheet)
    }
    val sorted =
        when (tab) {
            PersonTab.Experience -> 0
            PersonTab.Projects -> page.projects.size
            PersonTab.Skills -> page.skills.size
            PersonTab.Interests -> page.interests.size
        }
    Box {
        MoreButton(onClick = { isOpen = true }, contentDescription = stringResource(R.string.brands_more_options))
        DropdownMenu(expanded = isOpen, onDismissRequest = { isOpen = false }) {
            MenuItem(R.string.people_add_cv, R.drawable.ic_description) { open(PageSheet.Cv) }
            if (sorted > 1) MenuItem(R.string.people_change_order, R.drawable.ic_swap_vert) { open(PageSheet.Order(tab)) }
            MenuItem(R.string.people_name_and_username, R.drawable.ic_badge) {
                isOpen = false
                navigator.open(AppRoute.Profile)
            }
            if (page.state == OwnPage.State.PUBLIC) {
                MenuItem(R.string.people_what_people_see, R.drawable.ic_visibility) { open(PageSheet.Seen) }
                MenuItem(R.string.people_make_private, R.drawable.ic_lock) { open(PageSheet.MakePrivate) }
            }
        }
    }
}

@Composable
private fun OwnBarAction(
    page: OwnPage,
    isUnbegun: Boolean,
    pages: OwnPageViewModel,
    modifier: Modifier,
) {
    when {
        page.state == OwnPage.State.REMOVED -> {
            Button(
                onClick = pages::askForReview,
                modifier = modifier,
                enabled = !page.isReviewAsked,
                busy = pages.saving != null && pages.sheet == null,
            ) { Text(stringResource(if (page.isReviewAsked) R.string.people_review_asked else R.string.people_review_ask)) }
        }

        isUnbegun -> {
            Button(onClick = { pages.open(PageSheet.Cv) }, modifier = modifier) { Text(stringResource(R.string.people_add_cv)) }
        }

        else -> {
            Button(onClick = { pages.open(PageSheet.Publish) }, modifier = modifier) { Text(stringResource(R.string.people_publish)) }
        }
    }
}

/** What others see at the top, once they can, with who sees it now. */
@Composable
private fun OwnHeader(
    page: OwnPage,
    pages: OwnPageViewModel,
    app: AppContainer,
    navigator: AppNavigator,
) = Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
    val isPublic = page.state == OwnPage.State.PUBLIC
    if (page.state == OwnPage.State.REMOVED) RemovedNotice(page.removedReason)
    ProfileHeader(
        name = page.name.ifBlank { stringResource(R.string.people_your_page) },
        mark = { size -> OwnPhoto(page, size) { pages.open(PageSheet.Photo) } },
        line = page.line,
        headline = page.now?.let { now -> { PersonHeadline(now, onBrand = { navigator.open(AppRoute.Brand(it)) }) } },
        withoutLine = {
            Text(
                stringResource(R.string.people_add_line),
                Modifier.clip(RoundedCornerShape(ZoonkRadius.sm)).clickable(role = Role.Button) { pages.open(PageSheet.Details) },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyLarge,
            )
        },
        isVerified = page.isVerified,
        wideMark = WIDE_PHOTO,
    ) {
        if (!isPublic) PlainFact(stringResource(R.string.people_only_you), R.drawable.ic_lock)
        page.place?.takeIf { page.showsPlace }?.let { PlainFact(it) }
        page.belt?.takeIf { page.showsBelt }?.let { BeltFact(it) }
        SocialLinks(page.links.filter { it.isShown }.map { it.url })
        page.addresses?.let { Addresses(it, app, pages) }
    }
}

@Composable
private fun OwnPhoto(
    page: OwnPage,
    size: Dp,
    onOpen: () -> Unit,
) {
    val label = stringResource(R.string.people_your_photo)
    val isHidden = page.photoState == OwnPage.PhotoState.HIDDEN && page.state == OwnPage.State.PUBLIC
    PersonPhoto(
        page.name,
        page.ownPhoto,
        size,
        Modifier
            .clip(CircleShape)
            .clickable(role = Role.Button, onClick = onOpen)
            .semantics { contentDescription = label }
            .alpha(if (isHidden) HIDDEN_ALPHA else 1f),
    )
}

/** One that came from another account isn't theirs to show here yet. */
internal val OwnPage.ownPhoto: String? get() = photoUrl.takeUnless { photoState == OwnPage.PhotoState.NEEDS_UPLOAD }

/** Where the page is: ours, then the person's own, which opens where it's set up. */
@Composable
private fun Addresses(
    addresses: OwnAddresses,
    app: AppContainer,
    pages: OwnPageViewModel,
) = FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
    PlainFact(addresses.page.label, R.drawable.ic_stat_zoonk)
    val label = addresses.site?.label ?: stringResource(R.string.people_own_address)
    val context = LocalContext.current
    val language = currentLocale().language
    val summary by app.learnerSummary.summary.collectShown()
    val needsPlus =
        when (addresses.siteState) {
            OwnAddresses.SiteState.READY -> false

            OwnAddresses.SiteState.NEEDS_PLUS -> true

            // A username that can't be an address of ours still leaves them a domain of their own, which takes a subscription too.
            OwnAddresses.SiteState.NEEDS_ANOTHER_USERNAME -> summary.value?.let { it.tier != LearnerSummary.Tier.PLUS } == true

            OwnAddresses.SiteState.UNKNOWN_DEFAULT_OPEN_API -> return@FlowRow
        }
    val open: () -> Unit = {
        if (needsPlus) pages.open(PageSheet.Address) else openWebPage(context, AppLink.webUrl(OWN_DOMAIN_PATH, language))
    }
    Row(
        Modifier
            .clip(RoundedCornerShape(ZoonkRadius.sm))
            .clickable(role = Role.Button, onClick = open)
            .padding(vertical = FACT_ROOM),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        MarkIcon(R.drawable.ic_language, size = FACT_ICON)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), itemVerticalAlignment = Alignment.CenterVertically) {
            Text(label)
            if (needsPlus) Text(stringResource(R.string.account_with_subscription), style = MaterialTheme.typography.bodySmall)
        }
    }
}

/** Main's amber notice: Zoonk hid the page from others, and why. */
@Composable
internal fun RemovedNotice(reason: OwnPage.RemovedReason?) =
    Row(
        Modifier
            .fillMaxWidth()
            .background(MaterialTheme.zoonk.warning.copy(alpha = NOTICE_ALPHA), RoundedCornerShape(ZoonkRadius.xl))
            .padding(16.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        OnFirstLine(MaterialTheme.typography.titleMedium) {
            MarkIcon(R.drawable.ic_visibility_off, size = 20.dp, tint = MaterialTheme.zoonk.warningText)
        }
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                stringResource(R.string.people_removed),
                Modifier.semantics { heading() },
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
            )
            val why =
                when (reason) {
                    OwnPage.RemovedReason.IMPERSONATION -> R.string.people_removed_impersonation
                    OwnPage.RemovedReason.OFFENSIVE -> R.string.people_removed_offensive
                    OwnPage.RemovedReason.SPAM -> R.string.people_removed_spam
                    OwnPage.RemovedReason.OTHER, OwnPage.RemovedReason.UNKNOWN_DEFAULT_OPEN_API, null -> null
                }
            if (why == null) BrokenRules() else Text(stringResource(why), style = MaterialTheme.typography.bodyMedium)
        }
    }

@Composable
private fun BrokenRules() {
    val context = LocalContext.current
    val language = currentLocale().language
    val sentence = stringResource(R.string.people_removed_other)
    val rules = sentence.substringAfter("<rules>", "").substringBefore("</rules>")
    LinkText(
        buildAnnotatedString {
            append(sentence.substringBefore("<rules>"))
            append(statusLink(rules) { openWebPage(context, AppLink.webUrl(AppRoute.PageRules, language)) })
            append(sentence.substringAfter("</rules>"))
        },
        color = MaterialTheme.colorScheme.onSurface,
        style = MaterialTheme.typography.bodyMedium,
    )
}

/** The file and its bar, in the place its rows will take. */
@Composable
private fun CvWait(pages: OwnPageViewModel) {
    val run by pages.cvFollower.run.collectAsStateWithLifecycle()
    Column(Modifier.padding(top = 24.dp).widthIn(max = FORM_WIDTH), verticalArrangement = Arrangement.spacedBy(20.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier
                    .size(companyMarkSize(PLACE_MARK))
                    .background(
                        MaterialTheme.colorScheme.surfaceContainerHigh,
                        RoundedCornerShape(companyMarkSize(PLACE_MARK) * PLACE_CORNER_SHARE),
                    ),
                contentAlignment = Alignment.Center,
            ) {
                if (pages.isSendingCv) {
                    CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                } else {
                    MarkIcon(R.drawable.ic_description, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            Text(
                pages.cvName ?: stringResource(R.string.people_cv_yours),
                Modifier.weight(1f),
                maxLines = 1,
                overflow = TextOverflow.MiddleEllipsis,
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
            )
        }
        if (!pages.isSendingCv) {
            GenerationWait(
                GenerationKind.CvImport,
                run,
                onRetry =
                    pages.cvFollower::retry.takeIf {
                        run.failure ==
                            GenerationFailure.Connection
                    },
            )
        }
    }
}

private const val OWN_DOMAIN_PATH = "/page/domain"
private const val NOTICE_ALPHA = 0.1f
private val CHECK_BRANDS = 4.seconds
