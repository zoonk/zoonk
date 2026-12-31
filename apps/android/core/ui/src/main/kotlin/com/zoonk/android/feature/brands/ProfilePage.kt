package com.zoonk.android.feature.brands

import androidx.annotation.DrawableRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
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
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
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
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import com.zoonk.android.R
import com.zoonk.android.app.openWebPage
import com.zoonk.android.feature.social.linkIcon
import com.zoonk.android.feature.social.linkName
import com.zoonk.android.ui.components.CountTab
import com.zoonk.android.ui.components.CountTabs
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LinkLabel
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.PageSpan
import com.zoonk.android.ui.scaffold.TrackBarEdge
import com.zoonk.android.ui.scaffold.onPageSpan
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.scaffold.spreadFold
import com.zoonk.android.ui.theme.ZoonkRadius

/**
 * Main's `ProfilePage`: the page of a company, one of its products or a person. Who it is ([header]) and its views as [tabs] over the
 * open one's [body], which gets how wide its page is. Across an unfolded book's fold, the body faces who it is.
 */
@Composable
fun ProfilePage(
    name: String,
    tabs: List<CountTab>,
    tab: Int,
    onTab: (Int) -> Unit,
    onBack: () -> Unit,
    follow: @Composable () -> Unit,
    menu: @Composable () -> Unit,
    header: @Composable () -> Unit,
    columns: (width: Dp) -> Int = ::courseColumns,
    bottomBar: (@Composable ColumnScope.() -> Unit)? = null,
    body: LazyGridScope.(width: Dp) -> Unit,
) {
    val top: LazyGridScope.() -> Unit = {
        wide(key = "header") { header() }
        // One alone leads nowhere else.
        if (tabs.size > 1) wide(key = "tabs") { CountTabs(tabs, tab, onTab, Modifier.padding(top = 20.dp)) }
    }

    PageScaffold(
        onBack = onBack,
        title = { Text(name, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        actions = {
            follow()
            menu()
        },
        bottomBar = bottomBar,
    ) { padding ->
        FacingLists(Modifier.padding(padding).consumeWindowInsets(padding).imePadding(), columns, top = { top() }, body)
    }
}

/** One list: what a page starts with ([top]) over what it holds ([body]), which faces it across an unfolded book's fold. */
@Composable
fun FacingLists(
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
fun courseColumns(width: Dp): Int =
    when {
        width < CARDS_FROM -> 1
        width < 840.dp -> 2
        width < 1100.dp -> 3
        else -> 4
    }

/** Across the whole grid, where what's inside can still be narrower. */
fun LazyGridScope.wide(
    key: Any,
    content: @Composable () -> Unit,
) = item(key = key, span = { GridItemSpan(maxLineSpan) }, contentType = key) { Box { content() } }

/** What a tap opens that isn't a list row: its press shows a little past what it draws, so no corner cuts into it. */
fun Modifier.opens(onClick: () -> Unit): Modifier =
    fillMaxWidth()
        .bleed(PRESS_ROOM)
        .clip(RoundedCornerShape(ZoonkRadius.xl))
        .clickable(role = Role.Button, onClick = onClick)
        .padding(PRESS_ROOM)

val PRESS_ROOM = 8.dp

/**
 * Main's `ProfileHeader`: what a page is about, by its mark, its name, one line and a quiet row of [facts]. On a phone the
 * words go under the mark, so they keep the page's width.
 */
@Composable
fun ProfileHeader(
    name: String,
    mark: @Composable (Dp) -> Unit,
    line: String? = null,
    /** What somebody does and where, over their line. */
    headline: (@Composable () -> Unit)? = null,
    /** In the place of a line there isn't. */
    withoutLine: (@Composable () -> Unit)? = null,
    isVerified: Boolean = false,
    phoneMark: Dp = 52.dp,
    wideMark: Dp = 80.dp,
    facts: (@Composable () -> Unit)? = null,
) = BoxWithConstraints {
    val words: @Composable () -> Unit = {
        headline?.invoke()
        if (line == null) {
            withoutLine?.invoke()
        } else {
            ReadingText(line, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
        }
        facts?.let { ProfileFacts(it) }
    }
    val title: @Composable () -> Unit = {
        if (isVerified) {
            VerifiedName(name)
        } else {
            WholeWordsText(name, MaterialTheme.typography.headlineMedium, Modifier.pageTitle())
        }
    }

    if (maxWidth >= CARDS_FROM) {
        Row(horizontalArrangement = Arrangement.spacedBy(MARK_GAP), verticalAlignment = Alignment.CenterVertically) {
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
private fun VerifiedName(name: String) {
    val verified = stringResource(R.string.brands_verified)
    WholeWordsText(
        buildAnnotatedString {
            append(name)
            // Joined to the last word, so the check never starts a line alone.
            append("\u00A0")
            appendInlineContent(CHECK, verified)
        },
        MaterialTheme.typography.headlineMedium,
        inlineContent =
            mapOf(
                CHECK to
                    InlineTextContent(Placeholder(CHECK_EM, CHECK_EM, PlaceholderVerticalAlign.TextCenter)) {
                        VerifiedIcon(Modifier.fillMaxSize())
                    },
            ),
        modifier = Modifier.pageTitle(),
    )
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
fun FactLink(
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
fun WebsiteFact(
    url: String,
    host: String,
) = FactLink(url) {
    MarkIcon(R.drawable.ic_language, size = FACT_ICON)
    Text(host)
}

@Composable
fun PageFact(
    url: String,
    words: String,
) = FactLink(url) { Text(words) }

/** A page that says where it goes with a line under its words, since nothing else on the row shows it opens. */
@Composable
fun LinkFact(
    url: String,
    words: String,
) = FactLink(url) { LinkLabel(words) }

/** A person's or a company's own addresses, each its network's mark or a globe: one block, so it moves to the next line whole. */
@Composable
fun SocialLinks(links: List<String>) {
    if (links.isEmpty()) return
    FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        links.forEach { url ->
            FactLink(url, linkName(url)) { MarkIcon(linkIcon(url), size = FACT_ICON) }
        }
    }
}

@Composable
fun MenuItem(
    label: Int,
    @DrawableRes icon: Int,
    onClick: () -> Unit,
) = DropdownMenuItem(
    text = { Text(stringResource(label)) },
    onClick = onClick,
    leadingIcon = { Icon(painterResource(icon), contentDescription = null) },
)

/** The blue check after the name of a company that proved its website and subscribes, or of a person who subscribes. */
@Composable
fun VerifiedMark() = VerifiedIcon(Modifier.size(companyMarkSize(18.dp)))

@Composable
private fun VerifiedIcon(modifier: Modifier = Modifier) {
    Icon(
        painterResource(R.drawable.ic_verified_filled),
        contentDescription = stringResource(R.string.brands_verified),
        modifier = modifier,
        tint = MaterialTheme.colorScheme.tertiary,
    )
}

fun LazyGridScope.empty(content: @Composable () -> Unit) =
    wide(key = "empty") { Box(Modifier.fillMaxWidth().padding(top = 36.dp, bottom = 24.dp)) { content() } }

/** Main's `sm`: from here a page's header stands beside its mark and its courses are cards. */
val CARDS_FROM = 600.dp

/** Between a header's mark and the words beside it, on a wide page. */
val MARK_GAP = 20.dp

val FACT_ICON = 20.dp

private const val CHECK = "check"

/** 20 at the title's 30. */
private val CHECK_EM = (20f / 30).em
val FACT_ROOM = 4.dp

/** A list across a page's grid, no wider than its words read well. */
fun <T> LazyGridScope.rows(
    items: List<T>,
    key: (T) -> Any,
    row: @Composable (T) -> Unit,
) = itemsIndexed(
    items,
    key = { _, item -> key(item).toString() },
    span = { _, _ -> GridItemSpan(maxLineSpan) },
    contentType = { _, _ -> "row" },
) { index, item ->
    Box {
        Column(Modifier.padding(top = if (index == 0) 8.dp else 0.dp).widthIn(max = BRAND_COLUMN_WIDTH).bleed(LIST_ITEM_INSET)) {
            if (index > 0) ListDivider()
            row(item)
        }
    }
}

/** Main's `max-w-2xl` column. */
val BRAND_COLUMN_WIDTH = 672.dp
