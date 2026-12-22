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
import com.zoonk.api.models.FollowedBrand
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.time.Duration.Companion.milliseconds

/** One brand on the page, whichever read it came from: [follow] is null for someone without a session, who only opens it. */
internal data class BrandRow(
    val id: UUID,
    val slug: String,
    val mark: BrandMark,
    val line: String?,
    val follow: Follow?,
)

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
    val read: Resource<*> = if (visitor) app.brands.list[language] else app.brands.followed[language]
    val state = if (visitor) publicRows(app.brands, language) else followedRows(app.brands, language)
    val refreshing by read.isRefreshing.collectAsStateWithLifecycle()

    FollowVisit(follows, app.snackbars) { id ->
        state.value
            ?.more
            ?.firstOrNull { it.id == id }
            ?.mark
            ?.name
    }
    BrandsPage(
        state = state,
        query = query,
        found = searchedBrands(app.brands, query, language),
        saving = follows.saving,
        isRefreshing = refreshing,
        onRefresh = { scope.launch { read.refresh() } },
        onFollow = { follows.press(it.id, it.follow) },
        onOpen = { slug -> navigator.open(AppRoute.Brand(slug)) },
        onOpenFollowed = { brand ->
            if (brand.isNew) app.scope.launch { app.brands.openNews(brand.id) }
            navigator.open(AppRoute.Brand(brand.slug))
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
): LoadState<BrandRows> {
    val state by brands.list[language].collectShown()
    val shown = state
    return remember(shown) {
        shown.map { list -> BrandRows(more = list.map { BrandRow(it.id, it.slug, it.mark, it.line, follow = null) }) }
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
            BrandRows(
                following = list.following,
                more =
                    list.more.map { (brand, followed) ->
                        BrandRow(brand.id, brand.slug, brand.mark, brand.line, Follow(followed, brand.needsAgreement))
                    },
            )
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

/** What the words in the field find by a product's name; [settled] once it's known for the words typed now. */
internal data class FoundBrands(
    val ids: Set<UUID> = emptySet(),
    val settled: Boolean = true,
)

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
    val found by brands.search[BrandSearch(searched, language)].collectShown()
    return FoundBrands(found.value.orEmpty(), settled = found != LoadState.Idle && found != LoadState.Loading)
}

@Composable
internal fun BrandsPage(
    state: LoadState<BrandRows>,
    query: TextFieldState,
    found: FoundBrands,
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
                                brandRows(rows, query, found, saving, onFollow, onOpen, onOpenFollowed, onStartGoal)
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
    saving: Set<UUID>,
    onFollow: (BrandRow) -> Unit,
    onOpen: (String) -> Unit,
    onOpenFollowed: (FollowedBrand) -> Unit,
    onStartGoal: () -> Unit,
) {
    val words = query.text.trim().toString()
    val isShown = { id: UUID, name: String -> words.isEmpty() || matchesName(words, name) || id in found.ids }
    val following = rows.following.filter { isShown(it.id, it.name) }
    val more = rows.more.filter { isShown(it.id, it.mark.name) }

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

    if (following.isEmpty() && more.isEmpty()) {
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
    val line = if (brand.mark.ownPage) brand.line else stringResource(R.string.brands_made_by_zoonk)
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
