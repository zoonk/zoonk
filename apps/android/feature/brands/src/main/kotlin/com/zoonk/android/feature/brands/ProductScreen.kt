package com.zoonk.android.feature.brands

import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import androidx.core.net.toUri
import androidx.lifecycle.compose.collectAsStateWithLifecycle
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
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.api.models.BrandProduct
import com.zoonk.api.models.BrandProductUpdate
import kotlinx.coroutines.launch
import java.time.ZoneOffset
import java.util.Locale
import kotlin.time.toJavaInstant

/** Main's page of one of a company's products: what it is, then its lessons. */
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
    val finder = rememberCourseFinder(product.companyCourses, product.courses)
    val finished by app.finishedLessons.ids.collectAsStateWithLifecycle()
    val look = CardLook(brand.color, finished) { navigator.open(it.route(brand.slug)) }
    val people = rememberPeople(PeopleList.Product(brand.slug, product.slug), isShown = tab == ProductTab.People, app)

    ProfilePage(
        name = product.name,
        tabs = ProductTab.entries.map { CountTab(it.label(brand.isClaimed)) },
        tab = tab.ordinal,
        onTab = { tab = ProductTab.entries[it] },
        onBack = { navigator.back() },
        follow = { PageFollow(FollowTarget(product.id, FollowTarget.Kind.Product), product.name, brand.mark, app, navigator) },
        menu = { ProfileMenu(product.name, "/b/${brand.slug}/products/${product.slug}", site) },
        header = { ProductHeader(product) },
        columns = { if (tab == ProductTab.People) peopleColumns(it) else courseColumns(it) },
    ) { width ->
        when (tab) {
            ProductTab.Lessons -> {
                companyLessons(finder, look, width, nothingYet = { noLessons() })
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
private fun ProductTab.label(isClaimed: Boolean): String =
    stringResource(
        when (this) {
            ProductTab.Lessons -> if (isClaimed) R.string.brands_lessons else R.string.brands_courses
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
