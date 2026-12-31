package com.zoonk.android.feature.brands

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.items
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
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.account.VisitorBarLinks
import com.zoonk.android.feature.country.matchesName
import com.zoonk.android.feature.people.FollowedPersonRow
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.LoadMoreFooter
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.ProductMark
import com.zoonk.android.ui.components.SECTION_TITLE_GAP
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.PAGE_GAP
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.api.models.BrandSummary
import com.zoonk.api.models.FollowedBrand
import com.zoonk.api.models.FollowedPerson
import com.zoonk.api.models.FollowedProduct
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.time.Duration.Companion.milliseconds

/**
 * Main's Brands: every brand with a page, under the brands, products and people the learner follows. Someone signed in waits for all,
 * so nothing moves down under a press.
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
    val query = rememberTextFieldState()
    val scope = rememberCoroutineScope()
    val list = app.brands.list[BrandList(language)]
    val state by list.collectShown()
    val followed =
        if (visitor) {
            LoadState.Empty
        } else {
            app.brands.followed[language]
                .collectShown()
                .value
        }
    val people =
        if (visitor) {
            LoadState.Empty
        } else {
            app.people.followed
                .collectShown()
                .value
        }
    val found = searchedBrands(app.brands, query, language)
    val refreshing by list.isRefreshing.collectAsStateWithLifecycle()

    BrandsPage(
        state = if (followed.isAwaited || people.isAwaited) LoadState.Loading else state,
        followed = followed.value,
        people = people.value.orEmpty(),
        query = query,
        found = found,
        rest = restOf(app.brands, if (query.text.isBlank()) BrandList(language) else found.list),
        isRefreshing = refreshing,
        onRefresh = {
            scope.launch { list.refresh() }
            if (!visitor) {
                scope.launch { app.brands.followed[language].refresh() }
                scope.launch { app.people.followed.refresh() }
            }
        },
        onOpen = { route, news ->
            if (news != null) app.scope.launch { app.brands.openNews(news) }
            navigator.open(route)
        },
        onOpenPerson = { person ->
            if (person.isNew) app.scope.launch { app.people.openNews(person.username) }
            navigator.open(AppRoute.Person(person.username))
        },
        onBack = { navigator.back() },
        actions = { VisitorBarLinks(app, navigator, beside = BAR_BESIDE) },
    )
}

private val LoadState<*>.isAwaited get() = this == LoadState.Idle || this == LoadState.Loading

/** What someone's words find, by a product's name too; [settled] once it's known for the words typed now. */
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

/** The end of a list, which reads what's after it as it comes into sight. */
internal fun LazyGridScope.moreRows(
    rest: RestOfList,
    @StringRes failedText: Int,
) = wide(key = "rest") {
    LaunchedEffect(rest.cursor) { if (!rest.isLoading && !rest.failed) rest.load() }
    LoadMoreFooter(
        isLoading = rest.isLoading,
        failed = rest.failed,
        loadingLabel = stringResource(R.string.brands_loading_more),
        failedText = stringResource(failedText),
        onRetry = rest.load,
    )
}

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
    state: LoadState<BrandPage>,
    followed: FollowedBrands?,
    query: TextFieldState,
    found: FoundBrands,
    rest: RestOfList?,
    isRefreshing: Boolean,
    onRefresh: () -> Unit,
    /** Opens a brand or a product, with what's new from it when that's what opens. */
    onOpen: (AppRoute, news: FollowTarget?) -> Unit,
    onBack: () -> Unit,
    people: List<FollowedPerson> = emptyList(),
    onOpenPerson: (FollowedPerson) -> Unit = {},
    actions: @Composable () -> Unit = {},
) {
    val title = stringResource(R.string.navigation_brands)
    PageScaffold(onBack = onBack, title = { Text(title) }, actions = { actions() }) { padding ->
        when (state) {
            LoadState.Idle, LoadState.Loading -> {
                PageLoading(Modifier.padding(padding))
            }

            is LoadState.Failed -> {
                LoadFailedMessage(onRetry = onRefresh, modifier = Modifier.padding(padding))
            }

            is LoadState.Loaded, LoadState.Empty -> {
                PullToRefreshBox(
                    isRefreshing,
                    onRefresh,
                    Modifier
                        .fillMaxSize()
                        .padding(padding)
                        .consumeWindowInsets(padding)
                        .imePadding(),
                ) {
                    val shown = shownBrands(state.value?.brands.orEmpty(), followed, people, found, query.text.trim().toString())
                    FacingLists(
                        Modifier.fillMaxSize(),
                        columns = ::brandColumns,
                        top = { width ->
                            wide(key = "title") { PageTitleRow(title) }
                            wide(key = "search") { SearchBrands(query, Modifier.padding(top = 20.dp, bottom = 8.dp)) }
                            followedRows(shown, isAmongOthers = brandColumns(width) > 1, onOpen, onOpenPerson)
                        },
                    ) { width -> allRows(shown, found, rest, isAmongOthers = brandColumns(width) > 1, onOpen) }
                }
            }
        }
    }
}

/** What's on the page for the [words] typed: what the learner follows, then every brand. */
private class ShownBrands(
    val words: String,
    val following: List<FollowedBrand>,
    val products: List<FollowedProduct>,
    val people: List<FollowedPerson>,
    val all: List<BrandSummary>,
) {
    val hasFollowed get() = following.isNotEmpty() || products.isNotEmpty() || people.isNotEmpty()
}

private fun shownBrands(
    listed: List<BrandSummary>,
    followed: FollowedBrands?,
    people: List<FollowedPerson>,
    found: FoundBrands,
    words: String,
): ShownBrands {
    val isShown = { names: List<String> -> words.isEmpty() || names.any { matchesName(words, it) } }
    // A search can find a brand the list hasn't reached yet, and one by what it makes, which its row doesn't say.
    val foundIds = found.brands.mapTo(HashSet()) { it.id }
    return ShownBrands(
        words = words,
        following = followed?.following.orEmpty().filter { isShown(it.productNames + it.name) },
        products = followed?.products.orEmpty().filter { isShown(listOf(it.name, it.brand.name)) },
        people = people.filter { isShown(listOf(it.name)) },
        all = (listed + found.brands).distinctBy { it.id }.filter { isShown(listOf(it.name)) || it.id in foundIds },
    )
}

/** Main's grid: brands take less room than courses, so three fit where four of those do. */
internal fun brandColumns(width: Dp): Int =
    when {
        width < CARDS_FROM -> 1
        width < 1000.dp -> 2
        else -> 3
    }

private fun LazyGridScope.followedRows(
    shown: ShownBrands,
    isAmongOthers: Boolean,
    onOpen: (AppRoute, FollowTarget?) -> Unit,
    onOpenPerson: (FollowedPerson) -> Unit,
) {
    if (!shown.hasFollowed) return
    listTitle(key = "following", R.string.brands_followed)
    brandItems(shown.following, key = { "following-${it.id}" }) { brand ->
        FollowedRow(brand.name, brand.news?.headline() ?: brand.line, brand.isNew, brand.isVerified, isAmongOthers, mark = {
            BrandTile(brand.mark)
        }) {
            onOpen(brand.route, FollowTarget(brand.id, FollowTarget.Kind.Brand).takeIf { brand.isNew })
        }
    }
    brandItems(shown.products, key = { "following-${it.id}" }) { product ->
        FollowedRow(
            product.name,
            product.news?.headline() ?: product.line,
            product.isNew,
            isVerified = false,
            isAmongOthers,
            mark = { ProductMark(product.name, product.imageUrl, size = companyMarkSize(ROW_MARK)) },
        ) { onOpen(product.route, FollowTarget(product.id, FollowTarget.Kind.Product).takeIf { product.isNew }) }
    }
    brandItems(shown.people, key = {
        "following-@${it.username}"
    }) { person -> FollowedPersonRow(person, isAmongOthers) { onOpenPerson(person) } }
}

private fun LazyGridScope.allRows(
    shown: ShownBrands,
    found: FoundBrands,
    rest: RestOfList?,
    isAmongOthers: Boolean,
    onOpen: (AppRoute, FollowTarget?) -> Unit,
) {
    if (shown.hasFollowed && shown.all.isNotEmpty()) listTitle(key = "all", R.string.brands_all)
    brandItems(shown.all, key = { "all-${it.id}" }) { brand ->
        PictureRow(
            brand.name,
            brand.line,
            mark = { BrandTile(brand.mark) },
            beside = { if (brand.isVerified) VerifiedMark() },
            maxLines = 2,
            isAmongOthers = isAmongOthers,
        ) { onOpen(AppRoute.Brand(brand.slug), null) }
    }

    if (rest != null) {
        moreRows(rest, failedText = R.string.country_load_failed)
    } else if (shown.all.isEmpty() && !shown.hasFollowed) {
        wide(key = "no-match") {
            if (found.settled) {
                val line =
                    if (shown.words.isEmpty()) {
                        stringResource(R.string.brands_none)
                    } else {
                        stringResource(R.string.brands_no_match, shown.words)
                    }
                NoBrands(line) { onOpen(AppRoute.StartGoal(), null) }
            } else {
                Box(Modifier.fillMaxWidth().padding(top = 32.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            }
        }
    }
}

private val ROW_GAP = 8.dp

private fun LazyGridScope.listTitle(
    key: String,
    @StringRes title: Int,
) = wide(key) { SectionHeader(stringResource(title), Modifier.padding(top = PAGE_GAP, bottom = SECTION_TITLE_GAP - ROW_GAP)) }

private fun <T> LazyGridScope.brandItems(
    brands: List<T>,
    key: (T) -> String,
    row: @Composable (T) -> Unit,
) = items(brands, key = key, contentType = { "brand" }) { brand -> Box(Modifier.padding(top = ROW_GAP)) { row(brand) } }

/** What the learner follows, with its news in the place of its line and a dot until they open it. */
@Composable
private fun FollowedRow(
    name: String,
    line: String?,
    isNew: Boolean,
    isVerified: Boolean,
    isAmongOthers: Boolean,
    mark: @Composable () -> Unit,
    onClick: () -> Unit,
) = PictureRow(
    name,
    line,
    mark = mark,
    beside = {
        if (isVerified) VerifiedMark()
        if (isNew) NewMark()
    },
    maxLines = 2,
    isAmongOthers = isAmongOthers,
    onClick = onClick,
)

@Composable
private fun BrandTile(brand: BrandMark) = CompanyMark(brand, size = companyMarkSize(ROW_MARK))

@Composable
private fun SearchBrands(
    query: TextFieldState,
    modifier: Modifier,
) {
    val label = stringResource(R.string.brands_search)
    OutlinedTextField(
        state = query,
        modifier = modifier.widthIn(max = SEARCH_WIDTH).fillMaxWidth().semantics { contentDescription = label },
        placeholder = { Text(stringResource(R.string.brands_search_placeholder)) },
        leadingIcon = { Icon(painterResource(R.drawable.ic_search), contentDescription = null) },
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        lineLimits = TextFieldLineLimits.SingleLine,
    )
}

/** Nobody here makes it: a plan doesn't need them to be, so a goal can still start. */
@Composable
private fun NoBrands(
    line: String,
    onStartGoal: () -> Unit,
) {
    Column(
        Modifier.padding(top = 28.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        horizontalAlignment = Alignment.Start,
    ) {
        Text(line, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, style = MaterialTheme.typography.bodyMedium)
        OutlinedButton(onClick = onStartGoal) { Text(stringResource(R.string.brands_start_goal)) }
    }
}

private val TYPING_PAUSE = 250.milliseconds

private val ROW_MARK = 48.dp
private val SEARCH_WIDTH = 384.dp

/** The room the bar's title needs beside a visitor's links. */
private val BAR_BESIDE = 160.dp
