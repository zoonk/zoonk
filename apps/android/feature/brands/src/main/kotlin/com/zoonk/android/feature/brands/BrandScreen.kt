package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.account.VisitorBarLinks
import com.zoonk.android.feature.onboarding.start.GoalErrorAlert
import com.zoonk.android.feature.onboarding.start.GoalSenderViewModel
import com.zoonk.android.feature.onboarding.start.SentGoalOpens
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.GoalBox
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.DETAIL_GAP
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.BrandOpeningSummary
import com.zoonk.api.models.BrandProfile
import com.zoonk.api.models.BrandProfileCoursesInner
import kotlinx.coroutines.launch

/**
 * Main's page of one brand: a company's own courses, then its box, or, for a brand Zoonk wrote about, a goal of the
 * learner's own; then the courses Zoonk wrote about what it makes, and its open jobs.
 */
@Composable
fun BrandScreen(
    slug: String,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val profile = app.brands.profile[BrandInLanguage(slug, currentLocale().language)]
    val state by profile.collectShown()
    val scope = rememberCoroutineScope()

    ResourceScaffold(
        state,
        onBack = { navigator.back() },
        onRetry = { scope.launch { profile.refresh() } },
        onGoHome = { navigator.showRoot(AppTab.Today) },
    ) { BrandProfileScreen(it, app, navigator) }
}

@Composable
internal fun BrandProfileScreen(
    brand: BrandProfile,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val follows = viewModel { FollowViewModel(app.brands, createSavedStateHandle()) }
    val follow by app.brands.followState[brand.id].collectShown()
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val language = currentLocale().language
    val listed = remember(brand.id) { app.brands.isListedAsFollowed(brand.id, language) }
    val jobs =
        if (brand.kind.isByZoonk) {
            null
        } else {
            app.brands.jobs[brand.slug]
                .collectShown()
                .value.value
        }
    FollowVisit(follows, app.snackbars) { brand.mark }

    BrandPage(
        brand = brand,
        jobs = jobs.orEmpty(),
        following = follow.value?.following ?: listed,
        saving = brand.id in follows.saving,
        onFollow = {
            if (session is SessionState.SignedOut) {
                navigator.open(AppRoute.Login)
            } else {
                follows.press(brand.id, follow.value?.let { Follow(it.following, it.needsAgreement) } ?: Follow(listed))
            }
        },
        navigate = navigator::open,
        onBack = { navigator.back() },
        actions = { VisitorBarLinks(app, navigator, beside = 160.dp) },
    ) { example ->
        if (brand.kind.isCompany) {
            CompanyBox(brand.slug, example, app, navigator) { navigator.open(AppRoute.Ask(it)) }
        } else {
            OwnGoalBox(brand, example, app, navigator)
        }
    }
}

/** A brand that takes no requests, as far as this build knows: what's typed starts a goal of the learner's own. */
@Composable
private fun OwnGoalBox(
    brand: BrandProfile,
    example: String,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val language = currentLocale().language
    val goal = rememberTextFieldState()
    val sender = viewModel(key = "brand-goal") { GoalSenderViewModel(app.onboarding, app.analytics) }
    SentGoalOpens(sender, goal, navigator)

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        GoalBox(
            state = goal,
            onSubmit = { sender.send(it, language) },
            isSubmitting = sender.isSending,
            onPasteMaterial = { sender.pasteToStart(it, goal.text.toString()) },
            placeholder = example,
            note = madeByNote(brand),
        )
        GoalErrorAlert(
            sender.error,
            onCreateAccount = { navigator.open(AppRoute.Login) },
            onOpenPlan = { navigator.open(AppRoute.Plan()) },
            onSubscribe = { navigator.open(AppRoute.Subscription) },
        )
    }
}

@Composable
internal fun madeByNote(brand: BrandProfile): String? =
    if (brand.kind.isByZoonk) stringResource(R.string.brands_not_made_by, brand.name) else null

@Composable
internal fun BrandPage(
    brand: BrandProfile,
    jobs: List<BrandOpeningSummary>,
    following: Boolean,
    saving: Boolean,
    onFollow: () -> Unit,
    navigate: (AppRoute) -> Unit,
    onBack: () -> Unit,
    actions: @Composable () -> Unit = {},
    box: @Composable (example: String) -> Unit,
) {
    // A brand Zoonk wrote about is known by something it makes.
    val subject =
        brand.products
            .firstOrNull()
            ?.name
            ?.takeIf { brand.kind.isByZoonk } ?: brand.name

    PageScaffold(
        onBack = onBack,
        title = { Text(brand.name, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        actions = { actions() },
        columnWidth = BRAND_COLUMN_WIDTH,
    ) { padding ->
        BeforeFold(Modifier.padding(padding).consumeWindowInsets(padding).imePadding()) { beforeFold ->
            Box(beforeFold.verticalScroll(rememberScrollState())) {
                Column(
                    Modifier.centeredColumn(BRAND_COLUMN_WIDTH).padding(pagePadding()),
                    verticalArrangement = Arrangement.spacedBy(DETAIL_GAP),
                ) {
                    val ownBox = @Composable { box(brand.example ?: stringResource(R.string.brands_example, subject)) }
                    if (brand.kind.isByZoonk) {
                        Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
                            NameRow(brand, following, saving, onFollow)
                            Text(
                                stringResource(R.string.brands_question, subject),
                                Modifier.pageTitle(),
                                style = MaterialTheme.typography.displaySmall,
                            )
                            ownBox()
                        }
                    } else {
                        CompanyTop(brand, following, saving, onFollow)
                        BrandCourses(brand, navigate)
                        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                            if (brand.ownCourses.isNotEmpty()) PartTitle(stringResource(R.string.brands_something_else))
                            ownBox()
                        }
                    }
                    Courses(brand.courses, navigate)
                    Jobs(brand.slug, jobs, navigate)
                }
            }
        }
    }
}

/** Whose page it is and what it offers, with Follow by the name. */
@Composable
private fun CompanyTop(
    brand: BrandProfile,
    following: Boolean,
    saving: Boolean,
    onFollow: () -> Unit,
) = Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CompanyMark(brand.mark, size = companyMarkSize(56.dp))
        FollowButton(brand.name, following, saving, onFollow)
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(brand.name, Modifier.pageTitle(), style = MaterialTheme.typography.displaySmall)
        brand.line?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.lead) }
    }
}

/** Whose page it is, with Follow beside the name, or under it when both don't fit. */
@Composable
private fun NameRow(
    brand: BrandProfile,
    following: Boolean,
    saving: Boolean,
    onFollow: () -> Unit,
) {
    FlowRow(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalArrangement = Arrangement.spacedBy(8.dp),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        Row(
            Modifier.padding(end = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CompanyMark(brand.mark)
            Text(brand.name, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.titleSmall)
        }
        FollowButton(brand.name, following, saving, onFollow)
    }
}

@Composable
private fun Courses(
    courses: List<BrandProfileCoursesInner>,
    navigate: (AppRoute) -> Unit,
) = LinkList(stringResource(R.string.brands_courses), courses) { course ->
    ListRow(headline = { Text(course.title) }, onClick = { navigate(AppRoute.CatalogCourse(course.id.toString())) })
}

/** The company's open jobs, each with a plan to get ready for it. */
@Composable
private fun Jobs(
    brandSlug: String,
    jobs: List<BrandOpeningSummary>,
    navigate: (AppRoute) -> Unit,
) = LinkList(stringResource(R.string.brands_jobs), jobs) { job ->
    ListRow(
        headline = { Text(job.title) },
        onClick = { navigate(AppRoute.Job(brandSlug, job.slug)) },
        supporting = listRowDescription(job.place),
    )
}

@Composable
private fun <T> LinkList(
    title: String,
    items: List<T>,
    row: @Composable (T) -> Unit,
) {
    if (items.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        PartTitle(title)
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            items.forEachIndexed { index, item ->
                if (index > 0) ListDivider()
                row(item)
            }
        }
    }
}
