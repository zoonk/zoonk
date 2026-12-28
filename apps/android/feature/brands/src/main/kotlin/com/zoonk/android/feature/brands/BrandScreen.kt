package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.navigation.BrandTab
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.EmptyState
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.ProductMark
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.api.models.BrandOpeningSummary
import com.zoonk.api.models.BrandProductSummary
import com.zoonk.api.models.BrandProfile
import kotlinx.coroutines.launch

/** Main's page of one brand: who it is, then its courses, products, jobs and people, all always there. */
@Composable
fun BrandScreen(
    route: AppRoute.Brand,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val profile = app.brands.profile[BrandInLanguage(route.slug, currentLocale().language)]
    val state by profile.collectShown()
    val scope = rememberCoroutineScope()

    ResourceScaffold(
        state,
        onBack = { navigator.back() },
        onRetry = { scope.launch { profile.refresh() } },
        onGoHome = { navigator.showRoot(AppTab.Today) },
    ) { BrandProfileScreen(it, app, navigator, route.tab, route.topic) }
}

@Composable
internal fun BrandProfileScreen(
    brand: BrandProfile,
    app: AppContainer,
    navigator: AppNavigator,
    opensOn: BrandTab = BrandTab.Courses,
    topic: String? = null,
) {
    var tab by rememberSaveable { mutableStateOf(opensOn) }
    val finder = rememberCourseFinder(brand, app, topic)
    val jobs = openJobs(brand.slug, brand.hasJobs, app)

    ProfilePage(
        name = brand.name,
        tabs = BrandTab.entries.map { it.label() },
        tab = tab.ordinal,
        onTab = { tab = BrandTab.entries[it] },
        onBack = { navigator.back() },
        follow = { PageFollow(FollowTarget(brand.id, FollowTarget.Kind.Brand), brand.name, brand.mark, app, navigator) },
        menu = { ProfileMenu(brand.name, "/b/${brand.slug}", site = brand.url) },
        header = { BrandHeader(brand) },
        columns = { if (tab == BrandTab.Products) productColumns(it) else courseColumns(it) },
    ) { width ->
        when (tab) {
            BrandTab.Courses -> {
                courses(brand, finder, width, app, navigator)
            }

            BrandTab.Products -> {
                products(
                    brand.products,
                    across =
                        productColumns(width),
                ) { navigator.open(AppRoute.Product(brand.slug, it.slug)) }
            }

            BrandTab.Jobs -> {
                jobs(jobs, brand.slug, brand.name, navigator::open)
            }

            BrandTab.People -> {
                empty { NoPeople(brand.name, brand.isClaimed) }
            }
        }
    }
}

@Composable
private fun BrandTab.label(): String =
    stringResource(
        when (this) {
            BrandTab.Courses -> R.string.brands_courses
            BrandTab.Products -> R.string.brands_products_tab
            BrandTab.Jobs -> R.string.brands_jobs
            BrandTab.People -> R.string.brands_people
        },
    )

@Composable
private fun BrandHeader(brand: BrandProfile) {
    val domain = brand.domain
    ProfileHeader(
        name = brand.name,
        mark = { CompanyMark(brand.mark, size = it) },
        line = brand.line,
        isVerified = brand.isVerified,
        facts =
            if (domain == null && brand.links.isEmpty() && brand.isClaimed) {
                null
            } else {
                {
                    domain?.let { WebsiteFact("https://$it", it) }
                    SocialFacts(brand.links)
                    if (!brand.isClaimed) {
                        ZoonkFact()
                        LinkFact(BRANDS_URL, stringResource(R.string.brands_is_yours))
                    }
                }
            },
    )
}

private fun LazyGridScope.courses(
    brand: BrandProfile,
    finder: CourseFinder,
    width: Dp,
    app: AppContainer,
    navigator: AppNavigator,
) {
    wide(key = "finder") {
        Box(Modifier.padding(top = 20.dp, bottom = 16.dp)) { CourseFinderBar(finder, width, app, navigator) }
    }
    val shown = finder.courses
    if (shown.isEmpty()) {
        wide(key = "none") {
            Text(
                stringResource(if (finder.isSearching) R.string.brands_course_not_found else R.string.brands_courses_empty),
                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    } else {
        courseCards("courses", shown, brand.color, courseColumns(width)) { navigator.open(it.route(brand.slug)) }
    }
}

/** What a company makes, each by its picture, its name and what it's for. */
private fun LazyGridScope.products(
    products: List<BrandProductSummary>,
    across: Int,
    onOpen: (BrandProductSummary) -> Unit,
) {
    if (products.isEmpty()) {
        empty { EmptyState(stringResource(R.string.brands_products_empty), description = null, R.drawable.ic_package_2) }
        return
    }
    itemsIndexed(
        products,
        key = { _, product -> product.id.toString() },
        contentType = { _, _ -> "product" },
    ) { index, product ->
        PictureRow(
            product.name,
            product.line,
            Modifier.padding(top = if (index < across) 16.dp else 8.dp),
            mark = { ProductMark(product.name, product.imageUrl, size = companyMarkSize(64.dp)) },
            isAmongOthers = across > 1,
        ) { onOpen(product) }
    }
}

/** The jobs of a company's page, read as it opens so their tab has them at once; none for one that has none. */
@Composable
internal fun openJobs(
    brandSlug: String,
    hasJobs: Boolean,
    app: AppContainer,
): OpenJobs {
    if (!hasJobs) return OpenJobs(LoadState.Empty) {}
    val resource = app.brands.jobs[brandSlug]
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    return OpenJobs(state) { scope.launch { resource.refresh() } }
}

internal class OpenJobs(
    val state: LoadState<List<BrandOpeningSummary>>,
    val retry: () -> Unit,
)

/** The open jobs, each once with everywhere it is and its team. [name] is what someone can follow to hear of the first one. */
internal fun LazyGridScope.jobs(
    jobs: OpenJobs,
    brandSlug: String,
    name: String,
    navigate: (AppRoute) -> Unit,
    isShown: (BrandOpeningSummary) -> Boolean = { true },
) {
    when (val state = jobs.state) {
        LoadState.Idle, LoadState.Loading -> {
            wide(key = "loading") {
                Box(Modifier.fillMaxWidth().padding(top = 48.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            }
        }

        is LoadState.Failed -> {
            wide(key = "failed") { LoadFailedMessage(onRetry = jobs.retry, inBar = false) }
        }

        LoadState.Empty -> {
            empty { NoJobs(name) }
        }

        is LoadState.Loaded -> {
            val shown = state.value.filter(isShown)
            if (shown.isEmpty()) empty { NoJobs(name) }
            rows(shown, key = { it.id }) { job ->
                ListRow(
                    headline = { Text(job.title) },
                    onClick = { navigate(AppRoute.Job(brandSlug, job.slug)) },
                    supporting = listRowDescription(job.places.map { it.place }.factsLine()),
                    meta = job.team?.let { { Text(it, style = MaterialTheme.typography.bodySmall) } },
                )
            }
        }
    }
}

/** A list across a page's grid, no wider than its words read well. */
internal fun <T> LazyGridScope.rows(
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

/** Main's `lg` page has room for two. */
private fun productColumns(width: Dp): Int = if (width < 840.dp) 1 else 2
