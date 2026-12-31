package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.openWebPage
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.people.PeopleList
import com.zoonk.android.feature.social.SocialNetwork
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.navigation.BrandTab
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.CountTab
import com.zoonk.android.ui.components.EmptyState
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.ProductMark
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.api.models.BrandOpeningSummary
import com.zoonk.api.models.BrandProductSummary
import com.zoonk.api.models.BrandProfile
import kotlinx.coroutines.launch

/** Main's page of one brand: who it is, then its lessons, products, jobs and people, all always there. */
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
        onGoHome = { navigator.showRoot(AppTab.Learn) },
    ) { BrandProfileScreen(it, app, navigator, route.tab, route.topic) }
}

@Composable
internal fun BrandProfileScreen(
    brand: BrandProfile,
    app: AppContainer,
    navigator: AppNavigator,
    opensOn: BrandTab = BrandTab.Lessons,
    topic: String? = null,
) {
    var tab by rememberSaveable { mutableStateOf(opensOn) }
    val finder = rememberCourseFinder(brand.companyCourses, brand.allCourses, brand.topics, topic)
    val ask = rememberAskCompany(brand.slug, app)
    val finished by app.finishedLessons.ids.collectAsStateWithLifecycle()
    val look = CardLook(brand.color, finished) { navigator.open(it.route(brand.slug)) }
    val site = brand.domain.takeIf { tab == BrandTab.Lessons && finder.entries.isEmpty() && brand.products.isNotEmpty() }
    val jobs = openJobs(brand.slug, brand.hasJobs, app)
    val people = rememberPeople(PeopleList.Company(brand.slug), isShown = tab == BrandTab.People, app)

    ProfilePage(
        name = brand.name,
        tabs = BrandTab.entries.map { CountTab(it.label(brand.isClaimed)) },
        tab = tab.ordinal,
        onTab = { tab = BrandTab.entries[it] },
        onBack = { navigator.back() },
        follow = { PageFollow(FollowTarget(brand.id, FollowTarget.Kind.Brand), brand.name, brand.mark, app, navigator) },
        menu = { ProfileMenu(brand.name, "/b/${brand.slug}", site = brand.url) },
        header = { BrandHeader(brand) },
        columns = {
            when (tab) {
                BrandTab.Products -> productColumns(it)
                BrandTab.People -> peopleColumns(it)
                BrandTab.Lessons, BrandTab.Jobs -> courseColumns(it)
            }
        },
        bottomBar = site?.let { { VisitSite(it) } },
    ) { width ->
        when (tab) {
            BrandTab.Lessons -> {
                companyLessons(
                    finder,
                    look,
                    width,
                    nothingYet = {
                        if (brand.products.isEmpty()) {
                            noLessons()
                        } else {
                            productPictures(brand.products, width) { navigator.open(AppRoute.Product(brand.slug, it.slug)) }
                        }
                    },
                    pageName = brand.name,
                ) { WantedAction(brand, finder.words, ask, navigator) }
                // A long page has a field at its top already, which sends what nobody finds.
                if (if (brand.isClaimed) !finder.isLong else finder.words.isEmpty()) {
                    wide(key = "ask") {
                        Box(Modifier.padding(top = 40.dp)) {
                            if (brand.isClaimed) AskCompany(brand.name, ask) else StartOnZoonk(navigator)
                        }
                    }
                }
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
                people(people, peopleColumns(width), onOpen = { navigator.open(AppRoute.Person(it.username)) }) {
                    NoPeople(brand.name, brand.isClaimed, onOwnPage = { navigator.open(AppRoute.Person()) })
                }
            }
        }
    }
}

/** A company that teaches nothing yet: its own website is the way on. */
@Composable
private fun VisitSite(domain: String) {
    val context = LocalContext.current
    TaskActions { main ->
        Button(onClick = { openWebPage(context, "https://$domain") }, modifier = main) {
            Text(stringResource(R.string.brands_visit, domain))
        }
    }
}

@Composable
private fun BrandTab.label(isClaimed: Boolean): String =
    stringResource(
        when (this) {
            BrandTab.Lessons -> if (isClaimed) R.string.brands_lessons else R.string.brands_courses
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
                    // One we have no mark for would be a second globe that says nothing.
                    SocialLinks(brand.links.filter { SocialNetwork.of(it) != null })
                    if (!brand.isClaimed) {
                        ZoonkFact()
                        LinkFact(BRANDS_URL, stringResource(R.string.brands_is_yours))
                    }
                }
            },
    )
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
    // A letter for each says nothing, so they have marks once one has a picture.
    val hasPictures = products.any { it.imageUrl != null }
    itemsIndexed(
        products,
        key = { _, product -> product.id.toString() },
        contentType = { _, _ -> "product" },
    ) { index, product ->
        PictureRow(
            product.name,
            product.line,
            Modifier.padding(top = if (index < across) 16.dp else 8.dp),
            mark = { if (hasPictures) ProductMark(product.name, product.imageUrl, size = companyMarkSize(64.dp)) },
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
    /** The company's own, for a list of only some of them. */
    others: CompanyJobs? = null,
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
            if (shown.isEmpty()) empty { NoJobs(name, others) }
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

/** Main's `lg` page has room for two. */
private fun productColumns(width: Dp): Int = if (width < 840.dp) 1 else 2
