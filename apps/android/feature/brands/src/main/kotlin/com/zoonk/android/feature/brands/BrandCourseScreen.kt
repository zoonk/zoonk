package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.account.VisitorBarLinks
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.subscription.LogInAction
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.BrandCoursePicture
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.BarNoteInPage
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.BottomBar
import com.zoonk.android.ui.scaffold.DETAIL_GAP
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.barNoteViewport
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.scaffold.plusBottom
import com.zoonk.android.ui.scaffold.rememberBarNoteRoom
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.BrandCourse
import com.zoonk.api.models.BrandProfile
import kotlinx.coroutines.launch

/**
 * Main's page of one of a company's courses: what it solves and the lessons it promises. A course that left the
 * company's page shows what the company has instead, since its address may be on a printed poster.
 */
@Composable
fun BrandCourseScreen(
    brandSlug: String,
    slug: String,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val language = currentLocale().language
    val profile = app.brands.profile[BrandInLanguage(brandSlug, language)]
    val state by profile.collectShown()
    val scope = rememberCoroutineScope()

    val link = CourseInLanguage(brandSlug, slug, language)
    val address = app.brands.course[link]

    ResourceScaffold(
        state,
        onBack = { navigator.back() },
        onRetry = { scope.launch { profile.refresh() } },
        onGoHome = { navigator.showRoot(AppTab.Today) },
    ) { brand ->
        val read = if (brand.holds(slug)) null else address.collectShown().value
        when (val opening = brand.openingOf(slug, read)) {
            BrandCourseOpening.Company -> {
                BrandProfileScreen(brand, app, navigator)
            }

            is BrandCourseOpening.Course -> {
                StartableCourse(opening.course, link, brand, app, navigator)
            }

            is BrandCourseOpening.Reading -> {
                ResourceScaffold(
                    opening.state,
                    onBack = { navigator.back() },
                    onRetry = { scope.launch { address.refresh() } },
                    onGoHome = { navigator.showRoot(AppTab.Today) },
                ) {}
            }
        }
    }
}

/** Once the company took the course away, reading it again shows the company's page. */
@Composable
private fun StartableCourse(
    course: BrandCourse,
    link: CourseInLanguage,
    brand: BrandProfile,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val plan =
        viewModel(key = "brand-course-${course.id}") {
            CompanyPlanViewModel(createSavedStateHandle()) { agreed ->
                app.brandRequests.startCourse(brand.slug, course.id, agreed, link.language).also {
                    if (it is WriteOutcome.Done && it.value == CompanyPlanStart.CourseGone) app.brands.refreshCourse(link)
                }
            }
        }
    CompanyPlanVisit(plan, brand.mark, app, navigator)
    BrandCoursePage(
        course = course,
        company = brand.mark,
        plan = plan,
        navigate = navigator::open,
        onBack = { navigator.back() },
        actions = { VisitorBarLinks(app, navigator, beside = 160.dp) },
    )
}

@Composable
internal fun BrandCoursePage(
    course: BrandCourse,
    company: BrandMark,
    plan: CompanyPlanViewModel,
    navigate: (AppRoute) -> Unit,
    onBack: () -> Unit,
    actions: @Composable () -> Unit = {},
) {
    val room = rememberBarNoteRoom()

    PageScaffold(
        onBack = onBack,
        title = { Text(course.title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        actions = { actions() },
        columnWidth = BRAND_COLUMN_WIDTH,
    ) { padding ->
        // The bar stays under the course it starts, on the page before an unfolded book's fold.
        BeforeFold(Modifier.padding(padding)) { beforeFold ->
            Column(beforeFold.fillMaxSize()) {
                Box(
                    Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .barNoteViewport(room)
                        .verticalScroll(rememberBarScrollState()),
                ) {
                    Column(
                        Modifier.centeredColumn(BRAND_COLUMN_WIDTH).padding(pagePadding().plusBottom(room.height)),
                        verticalArrangement = Arrangement.spacedBy(DETAIL_GAP),
                    ) {
                        CourseTop(course, company)
                        Lessons(course.lessons)
                        BarNoteInPage(room)
                    }
                }
                BottomBar(
                    columnWidth = BRAND_COLUMN_WIDTH,
                    note = companyPlanNote(plan.stop.takeIf { !plan.asksConsent }),
                    noteRoom = room,
                ) {
                    TaskActions { main ->
                        if (plan.stop.needsAccount) LogInAction(onClick = { navigate(AppRoute.Login) })
                        CompanyPlanAction(plan, stringResource(R.string.brands_course_start), navigate, main)
                    }
                }
            }
        }
    }
}

@Composable
private fun CourseTop(
    course: BrandCourse,
    company: BrandMark,
) = Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
    CompanyLine(company)
    course.imageUrl?.let { BrandCoursePicture(company.color, it, Modifier.fillMaxWidth().aspectRatio(PICTURE_RATIO)) }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(course.title, Modifier.pageTitle(), style = MaterialTheme.typography.displaySmall)
        Text(course.line, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.lead)
    }
}

@Composable
private fun Lessons(lessons: List<String>) =
    Column(Modifier.bleed(LIST_ITEM_INSET)) {
        lessons.forEachIndexed { index, lesson ->
            if (index > 0) ListDivider()
            ListRow(
                headline = { Text(lesson, style = MaterialTheme.typography.bodyLarge) },
                headlineStyle = MaterialTheme.typography.bodyLarge,
                lead = { RowNumber(index) },
            )
        }
    }
