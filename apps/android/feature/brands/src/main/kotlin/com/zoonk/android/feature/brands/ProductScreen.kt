package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.people.PeopleList
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.navigation.BrandTab
import com.zoonk.android.navigation.ProductTab
import com.zoonk.android.ui.components.CountTab
import com.zoonk.android.ui.components.EmptyState
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.ProductMark
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.api.models.BrandCourse
import com.zoonk.api.models.BrandProduct
import com.zoonk.api.models.BrandProductUpdate
import kotlinx.coroutines.launch
import java.time.ZoneOffset
import java.util.Locale
import java.util.UUID
import kotlin.time.toJavaInstant

/** Main's page of one of a company's products: what it's for, then what people learn to do with it. */
@Composable
fun ProductScreen(
    route: AppRoute.Product,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val product = app.brands.product[ProductInLanguage(route.brandSlug, route.slug, currentLocale().language)]
    val state by product.collectShown()
    val scope = rememberCoroutineScope()

    ResourceScaffold(
        state,
        onBack = { navigator.back() },
        onRetry = { scope.launch { product.refresh() } },
        onGoHome = { navigator.showRoot(AppTab.Learn) },
    ) { ProductPage(it, app, navigator, route.tab) }
}

@Composable
private fun ProductPage(
    product: BrandProduct,
    app: AppContainer,
    navigator: AppNavigator,
    opensOn: ProductTab,
) {
    var tab by rememberSaveable { mutableStateOf(opensOn) }
    val brand = product.brand
    // Its company's own address is on the company's page, which someone almost always came from.
    val company by app.brands.profile[BrandInLanguage(brand.slug, currentLocale().language)].collectShown()
    val site =
        company.value?.url?.let { url ->
            url
                .toUri()
                .buildUpon()
                .path("/products/${product.slug}")
                .build()
                .toString()
        }
    val jobs = openJobs(brand.slug, company.value?.hasJobs == true, app)
    val people = rememberPeople(PeopleList.Product(brand.slug, product.slug), isShown = tab == ProductTab.People, app)

    ProfilePage(
        name = product.name,
        tabs = ProductTab.entries.map { CountTab(it.label()) },
        tab = tab.ordinal,
        onTab = { tab = ProductTab.entries[it] },
        onBack = { navigator.back() },
        follow = { PageFollow(FollowTarget(product.id, FollowTarget.Kind.Product), product.name, brand.mark, app, navigator) },
        menu = { ProfileMenu(product.name, "/b/${brand.slug}/products/${product.slug}", site) },
        header = { ProductHeader(product) },
        columns = {
            when {
                tab == ProductTab.About && it >= TITLES_BESIDE -> COLUMNS_WITH_TITLES
                tab == ProductTab.People -> peopleColumns(it)
                else -> courseColumns(it)
            }
        },
    ) { width ->
        when (tab) {
            ProductTab.About -> {
                uses(product, width) { navigator.open(it.route(brand.slug)) }
            }

            ProductTab.Updates -> {
                updates(product, navigator::open)
            }

            ProductTab.Jobs -> {
                val others = CompanyJobs(brand.name) { navigator.open(AppRoute.Brand(brand.slug, BrandTab.Jobs)) }
                jobs(jobs, brand.slug, product.name, navigator::open, others) { product.id in it.productIds }
            }

            ProductTab.People -> {
                people(people, peopleColumns(width), onOpen = { navigator.open(AppRoute.Person(it.username)) }) {
                    NoPeople(brand.name, brand.isClaimed, onOwnPage = { navigator.open(AppRoute.Person()) }, product.name)
                }
            }
        }
    }
}

@Composable
private fun ProductTab.label(): String =
    stringResource(
        when (this) {
            ProductTab.About -> R.string.brands_about
            ProductTab.Updates -> R.string.brands_updates
            ProductTab.Jobs -> R.string.brands_jobs
            ProductTab.People -> R.string.brands_people
        },
    )

@Composable
private fun ProductHeader(product: BrandProduct) =
    ProfileHeader(
        name = product.name,
        mark = { ProductMark(product.name, product.imageUrl, size = it) },
        line = product.line,
    ) {
        WebsiteFact(
            product.website,
            product.website
                .toUri()
                .host
                ?.removePrefix("www.") ?: product.website,
        )
        product.helpUrl?.let { PageFact(it, stringResource(R.string.brands_help)) }
    }

/** What a product is, each thing people do with it, how to use it, in order, then the rest. */
private fun LazyGridScope.uses(
    product: BrandProduct,
    width: Dp,
    onOpen: (BrandCourse) -> Unit,
) {
    val courses = product.courses.associateBy { it.id }
    val color = product.brand.color
    val placed = (product.howTo + product.uses.flatMap { it.courseIds }).toSet()
    val others = product.courses.filter { it.id !in placed }
    val isBeside = width >= TITLES_BESIDE
    // The tabs' own line is right over the first thing on the page.
    var startsPage = product.about == null

    fun band(
        id: String,
        courseIds: List<UUID>,
        isSteps: Boolean = false,
        line: String? = null,
        title: @Composable () -> String,
    ) {
        val listed =
            courseIds.mapNotNull(courses::get).mapIndexed { index, course -> ListedCourse(course, step = if (isSteps) index + 1 else null) }
        val hasLine = !startsPage
        startsPage = false
        if (isBeside) {
            wide(key = "line-$id") {
                if (hasLine) HorizontalDivider(Modifier.padding(vertical = 32.dp)) else Spacer(Modifier.height(24.dp))
            }
            item(key = "band-$id", contentType = "band") { BandTitle(title(), line, Modifier.padding(top = PRESS_ROOM)) }
        } else {
            wide(key = "band-$id") {
                Column(Modifier.padding(bottom = if (listed.isEmpty()) 0.dp else 12.dp)) {
                    if (hasLine) HorizontalDivider(Modifier.padding(top = 32.dp))
                    BandTitle(title(), line, Modifier.padding(top = 28.dp))
                }
            }
        }
        courseCards(id, listed, color, across = if (isBeside) COLUMNS_WITH_TITLES - 1 else courseColumns(width), isBeside, onOpen)
    }

    product.about?.let { about ->
        wide(key = "about") {
            ReadingText(
                about,
                Modifier.padding(top = 24.dp).widthIn(max = BRAND_COLUMN_WIDTH),
                style = MaterialTheme.typography.bodyLarge,
            )
        }
    }
    product.uses.forEach { use -> band(use.id.toString(), use.courseIds, line = use.line) { use.title } }
    if (product.howTo.isNotEmpty()) {
        band("howTo", product.howTo, isSteps = true) { stringResource(R.string.brands_how_to_use, product.name) }
    }
    if (others.isNotEmpty()) {
        band("others", others.map { it.id }) {
            stringResource(if (product.uses.isEmpty()) R.string.brands_courses else R.string.brands_more_courses)
        }
    }
}

/** Main's `lg` page: from here what a product is for stands beside its courses, in a column of its own. */
private val TITLES_BESIDE = 840.dp
private const val COLUMNS_WITH_TITLES = 4

/** One thing to do with a product, over the courses that teach it, or beside them where there's room. */
@Composable
private fun BandTitle(
    title: String,
    line: String?,
    modifier: Modifier,
) = Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
    WholeWordsText(title, MaterialTheme.typography.titleLarge, Modifier.semantics { heading() })
    line?.let { ReadingText(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
}

/** What came out in a product, the newest first. */
private fun LazyGridScope.updates(
    product: BrandProduct,
    navigate: (AppRoute) -> Unit,
) {
    if (product.updates.isEmpty()) {
        empty {
            EmptyState(
                stringResource(R.string.brands_updates_empty),
                stringResource(R.string.brands_updates_empty_follow, product.name),
                R.drawable.ic_auto_awesome,
            )
        }
    }
    rows(product.updates, key = { it.id }) { update ->
        ListRow(
            headline = { Text(update.title) },
            onClick = update.courseId?.let { course -> { navigate(AppRoute.CatalogCourse(course.toString())) } },
            leading = { MarkIcon(R.drawable.ic_auto_awesome) },
            meta = { Text(update.day(currentLocale())) },
            chevronSpace = product.updates.any { it.courseId != null },
        )
    }
}

/** Its day, or its month where that's all anyone said, with the year once it isn't this one's. */
private fun BrandProductUpdate.day(locale: Locale): String {
    val day = publishedAt.toJavaInstant().atZone(ZoneOffset.UTC).toLocalDate()
    return formatDate(day, locale, if (isMonthOnly) DateStyle.MonthShortName else DateStyle.Day)
}
