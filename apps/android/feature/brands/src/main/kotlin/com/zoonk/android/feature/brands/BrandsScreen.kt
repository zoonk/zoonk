package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.account.VisitorBarLinks
import com.zoonk.android.feature.country.matchesName
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.LoadMoreFooter
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pageListMargin
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.api.models.BrandSummary
import com.zoonk.api.models.FollowedBrand
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.time.Duration.Companion.milliseconds

/**
 * One brand on the page, whichever read it came from. Someone without a session only opens it, so [follow] is null, and
 * their list doesn't say what it makes.
 */
internal data class BrandRow(
    val id: UUID,
    val slug: String,
    val mark: BrandMark,
    val line: String?,
    val follow: Follow?,
    val productNames: List<String> = emptyList(),
    val isByZoonk: Boolean = false,
)

internal fun BrandSummary.row() = BrandRow(id, slug, mark, line, follow = null, isByZoonk = kind.isByZoonk)

internal fun BrandToFollow.row() =
    with(brand) { BrandRow(id, slug, mark, line, Follow(followed, needsAgreement), productNames, kind.isByZoonk) }

/** What the page lists: the brands the learner follows, then the rest. */
internal data class BrandRows(
    val following: List<FollowedBrand> = emptyList(),
    val more: List<BrandRow>,
)

/**
 * Main's Brands: the ones someone follows with what's new, then more to follow. Someone without a session sees every
 * brand, as on main's public list.
 */
@Composable
fun BrandsScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val language = currentLocale().language
    val session by app.sessions.state.collectAsStateWithLifecycle()
    // A session that can't be checked now still reads what's public.
    val visitor = session is SessionState.SignedOut || session == SessionState.Unavailable
    val follows = viewModel { FollowViewModel(app.brands, createSavedStateHandle()) }
    val query = rememberTextFieldState()
    val scope = rememberCoroutineScope()
    val read: Resource<*> = if (visitor) app.brands.list[BrandList(language)] else app.brands.followed[language]
    val found = if (visitor) searchedBrands(app.brands, query, language) else FoundBrands()
    val state = if (visitor) publicRows(app.brands, language, found) else followedRows(app.brands, language)
    val refreshing by read.isRefreshing.collectAsStateWithLifecycle()

    FollowVisit(follows, app.snackbars) { id ->
        state.value
            ?.more
            ?.firstOrNull { it.id == id }
            ?.mark
    }
    BrandsPage(
        state = state,
        query = query,
        found = found,
        rest = if (visitor) restOf(app.brands, if (query.text.isBlank()) BrandList(language) else found.list) else null,
        saving = follows.saving,
        isRefreshing = refreshing,
        onRefresh = { scope.launch { read.refresh() } },
        onFollow = { follows.press(it.id, it.follow) },
        onOpen = { slug -> navigator.open(AppRoute.Brand(slug)) },
        onOpenFollowed = { brand ->
            if (brand.isNew) app.scope.launch { app.brands.openNews(brand.id) }
            navigator.open(brand.route)
        },
        onStartGoal = { navigator.open(AppRoute.StartGoal()) },
        onBack = { navigator.back() },
        actions = { VisitorBarLinks(app, navigator, beside = BAR_BESIDE) },
    )
}

@Composable
private fun publicRows(
    brands: BrandsStore,
    language: String,
    found: FoundBrands,
): LoadState<BrandRows> {
    val state by brands.list[BrandList(language)].collectShown()
    val shown = state
    return remember(shown, found.brands) {
        shown.map { page ->
            // A search can find a brand the list hasn't reached yet.
            val all = (page.brands + found.brands).distinctBy { it.id }
            BrandRows(more = all.map { it.row() })
        }
    }
}

@Composable
private fun followedRows(
    brands: BrandsStore,
    language: String,
): LoadState<BrandRows> {
    val state by brands.followed[language].collectShown()
    val shown = state
    return remember(shown) {
        shown.map { list ->
            BrandRows(following = list.following, more = list.more.map { it.row() })
        }
    }
}

private fun <T, R> LoadState<T>.map(transform: (T) -> R): LoadState<R> =
    when (this) {
        is LoadState.Loaded -> LoadState.Loaded(transform(value))
        is LoadState.Failed -> this
        LoadState.Idle -> LoadState.Idle
        LoadState.Loading -> LoadState.Loading
        LoadState.Empty -> LoadState.Empty
    }

/** What a visitor's words find, by a product's name too; [settled] once it's known for the words typed now. */
internal data class FoundBrands(
    /** The search these came from; null with no words, and until the typing pauses. */
    val list: BrandList? = null,
    val brands: List<BrandSummary> = emptyList(),
    val settled: Boolean = true,
)

/** The part of a list still to read: it loads as the list's end shows, and a read that failed waits for the learner to try again. */
internal class RestOfList(
    /** Where it starts; null when nothing of the list could be read. */
    val cursor: String?,
    val isLoading: Boolean,
    val failed: Boolean,
    val load: () -> Unit,
)

/** Null when all of [list] is here, or its first read is on its way. */
@Composable
private fun restOf(
    brands: BrandsStore,
    list: BrandList?,
): RestOfList? {
    val scope = rememberCoroutineScope()
    var isLoading by remember(list) { mutableStateOf(false) }
    var failed by remember(list) { mutableStateOf(false) }
    if (list == null) return null
    val state by brands.list[list].collectShown()
    if (state is LoadState.Failed) {
        return RestOfList(cursor = null, isLoading = false, failed = true) { scope.launch { brands.list[list].refresh() } }
    }
    val cursor = state.value?.nextCursor ?: return null
    return RestOfList(cursor, isLoading, failed) {
        if (!isLoading) {
            isLoading = true
            failed = false
            scope.launch {
                failed = !brands.more(list)
                isLoading = false
            }
        }
    }
}

/** Names match as they're typed; what a product's name finds comes from the API once the typing pauses. */
@Composable
private fun searchedBrands(
    brands: BrandsStore,
    query: TextFieldState,
    language: String,
): FoundBrands {
    val words = query.text.trim().toString()
    var searched by remember { mutableStateOf("") }
    LaunchedEffect(words) {
        if (words.isNotEmpty()) delay(TYPING_PAUSE)
        searched = words
    }
    if (words.isEmpty()) return FoundBrands()
    if (searched != words) return FoundBrands(settled = false)
    val list = BrandList(language, words)
    val found by brands.list[list].collectShown()
    return FoundBrands(list, found.value?.brands.orEmpty(), settled = found is LoadState.Loaded || found == LoadState.Empty)
}

@Composable
internal fun BrandsPage(
    state: LoadState<BrandRows>,
    query: TextFieldState,
    found: FoundBrands,
    rest: RestOfList?,
    saving: Set<UUID>,
    isRefreshing: Boolean,
    onRefresh: () -> Unit,
    onFollow: (BrandRow) -> Unit,
    onOpen: (String) -> Unit,
    onOpenFollowed: (FollowedBrand) -> Unit,
    onStartGoal: () -> Unit,
    onBack: () -> Unit,
    actions: @Composable () -> Unit = {},
) {
    val title = stringResource(R.string.navigation_brands)
    PageScaffold(
        onBack = onBack,
        title = { Text(title) },
        actions = { actions() },
        columnWidth = BRAND_COLUMN_WIDTH,
    ) { padding ->
        when (state) {
            LoadState.Idle, LoadState.Loading -> {
                PageLoading(Modifier.padding(padding))
            }

            is LoadState.Failed -> {
                LoadFailedMessage(onRetry = onRefresh, modifier = Modifier.padding(padding))
            }

            is LoadState.Loaded, LoadState.Empty -> {
                PullToRefreshBox(isRefreshing, onRefresh, Modifier.fillMaxSize().padding(padding)) {
                    BeforeFold { beforeFold ->
                        LazyColumn(
                            modifier = beforeFold.centeredColumn(BRAND_COLUMN_WIDTH),
                            contentPadding = PaddingValues(top = 8.dp, bottom = 24.dp),
                        ) {
                            item(key = "title", contentType = "title") { PageTitleRow(title, Modifier.padding(horizontal = pageMargin())) }
                            val rows = state.value
                            if (rows == null) {
                                item(key = "none") { NoBrands(stringResource(R.string.brands_none), onStartGoal) }
                            } else {
                                brandRows(rows, query, found, rest, saving, onFollow, onOpen, onOpenFollowed, onStartGoal)
                            }
                        }
                    }
                }
            }
        }
    }
}

private fun LazyListScope.brandRows(
    rows: BrandRows,
    query: TextFieldState,
    found: FoundBrands,
    rest: RestOfList?,
    saving: Set<UUID>,
    onFollow: (BrandRow) -> Unit,
    onOpen: (String) -> Unit,
    onOpenFollowed: (FollowedBrand) -> Unit,
    onStartGoal: () -> Unit,
) {
    val words = query.text.trim().toString()
    val foundIds = found.brands.mapTo(HashSet()) { it.id }
    val isShown = { name: String, products: List<String> -> words.isEmpty() || (products + name).any { matchesName(words, it) } }
    val following = rows.following.filter { isShown(it.name, it.productNames) }
    val more = rows.more.filter { isShown(it.mark.name, it.productNames) || it.id in foundIds }

    item(key = "search", contentType = "search") {
        SearchBrands(query, Modifier.padding(horizontal = pageMargin()).padding(top = 20.dp))
    }

    if (following.isNotEmpty()) {
        item(key = "following", contentType = "header") { ListTitle(stringResource(R.string.brands_following_title)) }
        itemsIndexed(following, key = { _, brand -> "following-${brand.id}" }, contentType = { _, _ -> "followed" }) { index, brand ->
            Column(Modifier.padding(horizontal = pageListMargin())) {
                if (index > 0) ListDivider()
                FollowedBrandRow(brand) { onOpenFollowed(brand) }
            }
        }
    }

    if (more.isNotEmpty()) {
        val title =
            when {
                more.first().follow == null -> null
                rows.following.isEmpty() -> R.string.brands_to_follow_title
                else -> R.string.brands_more_title
            }
        item(key = "more", contentType = "header") {
            if (title == null) Box(Modifier.padding(top = 12.dp)) else ListTitle(stringResource(title))
        }
        itemsIndexed(more, key = { _, brand -> "more-${brand.id}" }, contentType = { _, _ -> "brand" }) { index, brand ->
            Column(Modifier.padding(horizontal = pageListMargin())) {
                if (index > 0) ListDivider()
                MoreBrandRow(brand, busy = brand.id in saving, onFollow = { onFollow(brand) }, onOpen = { onOpen(brand.slug) })
            }
        }
    }

    if (rest != null) {
        item(key = "rest") {
            LaunchedEffect(rest.cursor) { if (!rest.isLoading && !rest.failed) rest.load() }
            LoadMoreFooter(
                isLoading = rest.isLoading,
                failed = rest.failed,
                loadingLabel = stringResource(R.string.brands_loading_more),
                failedText = stringResource(R.string.country_load_failed),
                onRetry = rest.load,
            )
        }
    } else if (following.isEmpty() && more.isEmpty()) {
        item(key = "no-match") {
            if (found.settled) {
                NoBrands(stringResource(R.string.brands_no_match, words), onStartGoal)
            } else {
                Box(Modifier.fillMaxWidth().padding(top = 32.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            }
        }
    }
}

@Composable
private fun SearchBrands(
    query: TextFieldState,
    modifier: Modifier,
) {
    val label = stringResource(R.string.brands_search)
    OutlinedTextField(
        state = query,
        modifier = modifier.fillMaxWidth().semantics { contentDescription = label },
        placeholder = { Text(label) },
        leadingIcon = { Icon(painterResource(R.drawable.ic_search), contentDescription = null) },
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        lineLimits = TextFieldLineLimits.SingleLine,
    )
}

@Composable
private fun ListTitle(text: String) = SectionHeader(text, Modifier.padding(horizontal = pageMargin()).padding(top = 28.dp, bottom = 4.dp))

/** A brand the learner doesn't follow yet, with Follow at its end; for someone without a session, only its page. */
@Composable
private fun MoreBrandRow(
    brand: BrandRow,
    busy: Boolean,
    onFollow: () -> Unit,
    onOpen: () -> Unit,
) {
    val line = if (brand.isByZoonk) stringResource(R.string.brands_made_by_zoonk) else brand.line
    val follow = brand.follow
    if (follow == null) {
        ListRow(
            headline = { Text(brand.mark.name) },
            onClick = onOpen,
            leading = { CompanyMark(brand.mark) },
            leadingIsGlyph = false,
            supporting = listRowDescription(line),
        )
    } else {
        BrandActionRow(brand.mark, line, onOpen) { FollowButton(brand.mark.name, follow.following, busy, onFollow) }
    }
}

/** Nobody here makes it: a plan doesn't need them to be, so a goal can still start. */
@Composable
private fun NoBrands(
    line: String,
    onStartGoal: () -> Unit,
) {
    Column(
        Modifier.padding(horizontal = pageMargin()).padding(top = 28.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        horizontalAlignment = Alignment.Start,
    ) {
        Text(line, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, style = MaterialTheme.typography.bodyMedium)
        OutlinedButton(onClick = onStartGoal) { Text(stringResource(R.string.brands_start_goal)) }
    }
}

private val TYPING_PAUSE = 250.milliseconds

/** The room the bar's title needs beside a visitor's links. */
private val BAR_BESIDE = 160.dp

/** Main's `max-w-2xl` column. */
internal val BRAND_COLUMN_WIDTH = 672.dp
