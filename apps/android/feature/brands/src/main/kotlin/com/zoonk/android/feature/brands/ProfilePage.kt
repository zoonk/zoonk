package com.zoonk.android.feature.brands

import androidx.annotation.DrawableRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.openWebPage
import com.zoonk.android.feature.social.SocialNetwork
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.ui.components.CountTab
import com.zoonk.android.ui.components.CountTabs
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.EmptyState
import com.zoonk.android.ui.components.LinkLabel
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.TrackBarEdge
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.scaffold.spreadFold
import com.zoonk.android.ui.shareLink
import com.zoonk.android.ui.theme.ZoonkRadius

/**
 * Main's `ProfilePage`: the page of a company or one of its products. Who it is ([header]) and its views as [tabs] over the
 * open one's [body], which gets how wide its page is. Across an unfolded book's fold, the body faces who it is.
 */
@Composable
internal fun ProfilePage(
    name: String,
    tabs: List<String>,
    tab: Int,
    onTab: (Int) -> Unit,
    onBack: () -> Unit,
    follow: @Composable () -> Unit,
    menu: @Composable () -> Unit,
    header: @Composable () -> Unit,
    columns: (width: Dp) -> Int = ::courseColumns,
    body: LazyGridScope.(width: Dp) -> Unit,
) {
    val top: LazyGridScope.() -> Unit = {
        wide(key = "header") { header() }
        wide(key = "tabs") { CountTabs(tabs.map { CountTab(it) }, tab, onTab, Modifier.padding(top = 20.dp)) }
    }

    PageScaffold(
        onBack = onBack,
        title = { Text(name, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        actions = {
            follow()
            menu()
        },
    ) { padding ->
        FacingLists(Modifier.padding(padding).consumeWindowInsets(padding).imePadding(), columns, top = { top() }, body)
    }
}

/** One list: what a page starts with ([top]) over what it holds ([body]), which faces it across an unfolded book's fold. */
@Composable
internal fun FacingLists(
    modifier: Modifier,
    columns: (width: Dp) -> Int,
    top: LazyGridScope.(width: Dp) -> Unit,
    body: LazyGridScope.(width: Dp) -> Unit,
) {
    var span by remember { mutableStateOf<PageSpan?>(null) }

    BoxWithConstraints(modifier.onPageSpan { span = it }) {
        val fold = spreadFold(maxWidth, span)
        if (fold == null) {
            BeforeFold { beforeFold ->
                ProfileGrid(beforeFold, columns) { width ->
                    top(width)
                    body(width)
                }
            }
        } else {
            Row {
                ProfileGrid(Modifier.width(fold.start).semantics { isTraversalGroup = true }, columns) { width -> top(width) }
                ProfileGrid(
                    Modifier.weight(1f).padding(start = fold.end - fold.start).semantics { isTraversalGroup = true },
                    columns,
                ) { width -> body(width) }
            }
        }
    }
}

/** A page's own list: as many courses side by side as fit its width, and everything else across it. */
@Composable
private fun ProfileGrid(
    modifier: Modifier,
    columns: (width: Dp) -> Int,
    content: LazyGridScope.(width: Dp) -> Unit,
) = BoxWithConstraints(modifier) {
    val width = maxWidth
    val state = rememberLazyGridState()
    TrackBarEdge(state)
    LazyVerticalGrid(
        columns = GridCells.Fixed(columns(width)),
        modifier = Modifier.fillMaxSize(),
        state = state,
        contentPadding = pagePadding(),
        horizontalArrangement = Arrangement.spacedBy(24.dp),
    ) { content(width) }
}

/** Main's grid: two courses side by side from a small tablet's page, four on a wide window's. */
internal fun courseColumns(width: Dp): Int =
    when {
        width < CARDS_FROM -> 1
        width < 840.dp -> 2
        width < 1100.dp -> 3
        else -> 4
    }

/** Across the whole grid, where what's inside can still be narrower. */
internal fun LazyGridScope.wide(
    key: Any,
    content: @Composable () -> Unit,
) = item(key = key, span = { GridItemSpan(maxLineSpan) }, contentType = key) { Box { content() } }

/** What a tap opens that isn't a list row: its press shows a little past what it draws, so no corner cuts into it. */
internal fun Modifier.opens(onClick: () -> Unit): Modifier =
    fillMaxWidth()
        .bleed(PRESS_ROOM)
        .clip(RoundedCornerShape(ZoonkRadius.xl))
        .clickable(role = Role.Button, onClick = onClick)
        .padding(PRESS_ROOM)

internal val PRESS_ROOM = 8.dp

/**
 * Main's `ProfileHeader`: what a page is about, by its mark, its name, one line and a quiet row of [facts]. On a phone the
 * words go under the mark, so they keep the page's width.
 */
@Composable
internal fun ProfileHeader(
    name: String,
    mark: @Composable (Dp) -> Unit,
    line: String? = null,
    isVerified: Boolean = false,
    phoneMark: Dp = 52.dp,
    wideMark: Dp = 80.dp,
    facts: (@Composable () -> Unit)? = null,
) = BoxWithConstraints {
    val words: @Composable () -> Unit = {
        line?.let {
            ReadingText(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
        }
        facts?.let { ProfileFacts(it) }
    }
    val title: @Composable () -> Unit = {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            WholeWordsText(name, MaterialTheme.typography.headlineMedium, Modifier.weight(1f, fill = false).pageTitle())
            if (isVerified) VerifiedMark(20.dp)
        }
    }

    if (maxWidth >= CARDS_FROM) {
        Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
            mark(companyMarkSize(wideMark))
            Column(Modifier.widthIn(max = BRAND_COLUMN_WIDTH), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                title()
                words()
            }
        }
    } else {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
                mark(companyMarkSize(phoneMark))
                title()
            }
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) { words() }
        }
    }
}

@Composable
private fun ProfileFacts(content: @Composable () -> Unit) =
    CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onSurfaceVariant) {
        ProvideTextStyle(MaterialTheme.typography.bodyMedium) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp), itemVerticalAlignment = Alignment.CenterVertically) { content() }
        }
    }

/** A page elsewhere, in the row under someone's name. Its touch target reaches past its words, as a link's does. */
@Composable
private fun FactLink(
    url: String,
    label: String? = null,
    content: @Composable () -> Unit,
) {
    val context = LocalContext.current
    Row(
        Modifier
            .clip(RoundedCornerShape(ZoonkRadius.sm))
            .clickable(role = Role.Button) { openWebPage(context, url) }
            .then(if (label == null) Modifier else Modifier.semantics { contentDescription = label })
            .padding(vertical = FACT_ROOM),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) { content() }
}

@Composable
internal fun WebsiteFact(
    url: String,
    host: String,
) = FactLink(url) {
    MarkIcon(R.drawable.ic_language, size = FACT_ICON)
    Text(host)
}

@Composable
internal fun PageFact(
    url: String,
    words: String,
) = FactLink(url) { Text(words) }

/** A page that says where it goes with a line under its words, since nothing else on the row shows it opens. */
@Composable
internal fun LinkFact(
    url: String,
    words: String,
) = FactLink(url) { LinkLabel(words) }

/** Each network by its own mark, in the order they were given. A page we can't name isn't shown. */
@Composable
internal fun SocialFacts(links: List<String>) {
    links.forEach { url ->
        val network = SocialNetwork.of(url) ?: return@forEach
        FactLink(url, network.label) { MarkIcon(network.icon, size = FACT_ICON) }
    }
}

/** Who wrote the courses of a company that has no part in them. */
@Composable
internal fun ZoonkFact() =
    Row(
        Modifier.padding(vertical = FACT_ROOM),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        MarkIcon(R.drawable.ic_stat_zoonk, size = FACT_ICON)
        Text(stringResource(R.string.brands_courses_by_zoonk))
    }

/** The blue check after a company's name: it proved its website and subscribes, so the page is its own. */
@Composable
internal fun VerifiedMark(size: Dp = 18.dp) {
    Icon(
        painterResource(R.drawable.ic_verified_filled),
        contentDescription = stringResource(R.string.brands_verified),
        modifier = Modifier.size(companyMarkSize(size)),
        tint = MaterialTheme.colorScheme.tertiary,
    )
}

/** What else there is to do with a page: send it to someone, or open it on the company's own site. */
@Composable
internal fun ProfileMenu(
    name: String,
    path: String,
    site: String?,
) {
    val context = LocalContext.current
    val language = currentLocale().language
    var open by remember { mutableStateOf(false) }
    Box {
        MoreButton(onClick = { open = true }, contentDescription = stringResource(R.string.brands_more_options))
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            MenuItem(R.string.brands_share, R.drawable.ic_share) {
                open = false
                context.shareLink(AppLink.webUrl(path, language), name)
            }
            site?.let {
                MenuItem(R.string.brands_own_site, R.drawable.ic_school) {
                    open = false
                    openWebPage(context, it)
                }
            }
        }
    }
}

@Composable
private fun MenuItem(
    label: Int,
    @DrawableRes icon: Int,
    onClick: () -> Unit,
) = DropdownMenuItem(
    text = { Text(stringResource(label)) },
    onClick = onClick,
    leadingIcon = { Icon(painterResource(icon), contentDescription = null) },
)

internal fun LazyGridScope.empty(content: @Composable () -> Unit) =
    wide(key = "empty") { Box(Modifier.fillMaxWidth().padding(top = 36.dp, bottom = 24.dp)) { content() } }

@Composable
internal fun NoJobs(name: String) =
    EmptyState(stringResource(R.string.brands_jobs_empty), stringResource(R.string.brands_jobs_empty_follow, name), R.drawable.ic_work)

@Composable
internal fun NoPeople(
    company: String,
    isClaimed: Boolean,
) {
    val context = LocalContext.current
    EmptyState(
        title = stringResource(R.string.brands_people_empty),
        description =
            if (isClaimed) {
                stringResource(R.string.brands_people_empty_claimed, company)
            } else {
                stringResource(R.string.brands_people_empty_unclaimed)
            },
        icon = R.drawable.ic_group,
        action =
            if (isClaimed) {
                null
            } else {
                {
                    OutlinedButton(onClick = { openWebPage(context, BRANDS_URL) }) { Text(stringResource(R.string.brands_claim)) }
                }
            },
    )
}

/** Where a company takes its page over, which is a site of its own. */
internal const val BRANDS_URL = "https://brands.zoonk.com"

/** Main's `sm`: from here a page's header stands beside its mark and its courses are cards. */
internal val CARDS_FROM = 600.dp

private val FACT_ICON = 20.dp
internal val FACT_ROOM = 4.dp
