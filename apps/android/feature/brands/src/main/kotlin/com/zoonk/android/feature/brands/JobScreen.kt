package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.openWebPage
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.account.VisitorBarLinks
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.BarNoteInPage
import com.zoonk.android.ui.scaffold.BarNoteRoom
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
import com.zoonk.api.models.BrandOpening
import com.zoonk.api.models.BrandOpeningSection
import kotlinx.coroutines.launch

/** Main's page of one of a company's jobs: apply, or get ready for it. */
@Composable
fun JobScreen(
    job: BrandJob,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val language = currentLocale().language
    val opening = app.brands.job[JobInLanguage(job, language)]
    val profile = app.brands.profile[BrandInLanguage(job.brandSlug, language)]
    val openingState by opening.collectShown()
    val profileState by profile.collectShown()
    val scope = rememberCoroutineScope()

    ResourceScaffold(
        openingState.with(profileState) { shown, brand -> shown to brand.mark },
        onBack = { navigator.back() },
        onRetry = {
            scope.launch { opening.refresh() }
            scope.launch { profile.refresh() }
        },
        onGoHome = { navigator.showRoot(AppTab.Today) },
    ) { (shown, company) ->
        val context = LocalContext.current
        val plan =
            viewModel {
                CompanyPlanViewModel(createSavedStateHandle()) { agreed -> app.brandRequests.prepare(job, agreed, language) }
            }
        CompanyPlanVisit(plan, company, app, navigator)
        val isOpen = shown.isOpen && plan.stop != CompanyPlanStop.Closed
        JobPage(
            job = shown,
            isOpen = isOpen,
            company = company,
            plan = plan,
            onApply = { openWebPage(context, shown.applyUrl) },
            onOtherJobs = otherJobs(job, isOpen, app, navigator),
            navigate = navigator::open,
            onBack = { navigator.back() },
            actions = { VisitorBarLinks(app, navigator, beside = 160.dp) },
        )
    }
}

/** Two reads one page needs, shown once both are there. */
private fun <A, B, R> LoadState<A>.with(
    other: LoadState<B>,
    combine: (A, B) -> R,
): LoadState<R> {
    if (this is LoadState.Loaded && other is LoadState.Loaded) return LoadState.Loaded(combine(value, other.value))
    return listOf(this, other).firstNotNullOfOrNull { it as? LoadState.Failed } ?: LoadState.Loading
}

@Composable
internal fun JobPage(
    job: BrandOpening,
    isOpen: Boolean,
    company: BrandMark,
    plan: CompanyPlanViewModel,
    onApply: () -> Unit,
    navigate: (AppRoute) -> Unit,
    onBack: () -> Unit,
    /** Opens the company's page at its other open jobs, when this one is closed and it has any. */
    onOtherJobs: (() -> Unit)? = null,
    actions: @Composable () -> Unit = {},
) {
    BarredBrandPage(
        title = job.title,
        onBack = onBack,
        actions = actions,
        bottomBar = { room ->
            if (isOpen) {
                BottomBar(
                    columnWidth = BRAND_COLUMN_WIDTH,
                    note = jobPlanNote(plan, company.name, job.isPaidByCompany),
                    noteRoom = room,
                ) {
                    TaskActions { main ->
                        OutlinedButton(onClick = onApply) { Text(stringResource(R.string.brands_job_apply)) }
                        CompanyPlanAction(plan, stringResource(R.string.brands_job_prepare), navigate, main)
                    }
                }
            } else if (onOtherJobs != null) {
                BottomBar(columnWidth = BRAND_COLUMN_WIDTH) {
                    TaskActions { main ->
                        OpenJobsButton(onOtherJobs, main)
                    }
                }
            }
        },
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
            CompanyLine(company)
            StepTitle(job.title, Modifier.pageTitle())
        }
        FactList(
            buildList<@Composable () -> Unit> {
                job.place?.let { place -> add { Fact(stringResource(R.string.brands_job_where), place) } }
                job.team?.let { team -> add { Fact(stringResource(R.string.brands_job_team), team) } }
            },
        )
        JobAsks(stringResource(R.string.brands_job_work), job.linesOf(BrandOpeningSection.Kind.DOES))
        if (!isOpen) ClosedJobNote()
    }
}

/** The bar stays under what it acts on, on the page before an unfolded book's fold. */
@Composable
internal fun BarredBrandPage(
    title: String,
    onBack: () -> Unit,
    actions: @Composable () -> Unit,
    bottomBar: @Composable (room: BarNoteRoom) -> Unit,
    content: @Composable () -> Unit,
) {
    val room = rememberBarNoteRoom()

    PageScaffold(
        onBack = onBack,
        title = { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        actions = { actions() },
        columnWidth = BRAND_COLUMN_WIDTH,
    ) { padding ->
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
                        content()
                        BarNoteInPage(room)
                    }
                }
                bottomBar(room)
            }
        }
    }
}
