package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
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
import com.zoonk.android.data.value
import com.zoonk.android.feature.people.PeopleList
import com.zoonk.android.feature.people.PersonRow
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.SectionHeader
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
import com.zoonk.android.ui.scaffold.plusBottom
import com.zoonk.android.ui.scaffold.rememberBarNoteRoom
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.api.models.BrandOpening
import com.zoonk.api.models.BrandOpeningPlace
import com.zoonk.api.models.PersonSummary
import kotlinx.coroutines.launch
import java.util.UUID

/** Main's page of one of a company's jobs: everything its posting says, then apply, or get ready for it. */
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
                CompanyPlanViewModel(createSavedStateHandle()) { agreed, place ->
                    app.brandRequests.prepare(job.copy(slug = place ?: job.slug), agreed, language)
                }
            }
        val known by app.brands.knownLines[shown.id].collectShown()
        val people by app.people.list[PeopleList.Job(job.brandSlug, job.slug)].collectShown()
        CompanyPlanVisit(plan, company, app, navigator)
        val isOpen = shown.isOpen && plan.stop != CompanyPlanStop.Closed
        JobPage(
            job = shown,
            isOpen = isOpen,
            company = company,
            plan = plan,
            known = known.value.orEmpty(),
            people = people.value?.people.orEmpty(),
            onApply = { openWebPage(context, it.applyUrl) },
            onOtherJobs = otherJobs(job, isOpen, app, navigator),
            navigate = navigator::open,
            onBack = { navigator.back() },
            actions = { ProfileMenu(shown.title, "/b/${job.brandSlug}/jobs/${job.slug}", site = null) },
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
    known: Set<UUID>,
    onApply: (BrandOpeningPlace) -> Unit,
    navigate: (AppRoute) -> Unit,
    onBack: () -> Unit,
    /** Whom the company confirmed in this job, for whoever wants to see where it leads. */
    people: List<PersonSummary> = emptyList(),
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
                    note = companyPlanNote(plan.stop.takeIf { !plan.asksConsent }),
                    noteRoom = room,
                ) {
                    TaskActions { main -> JobActions(job, plan, onApply, navigate, main) }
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
        ProfileHeader(
            name = job.title,
            mark = { CompanyMark(company, size = it) },
            phoneMark = 44.dp,
            wideMark = 56.dp,
        ) { JobFacts(job) }
        if (!isOpen) ClosedJobNote()
        JobSections(job.sections, known)
        if (people.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SectionHeader(stringResource(R.string.people_who_do_it))
                people.forEach { person -> PersonRow(person, isAmongOthers = false) { navigate(AppRoute.Person(person.username)) } }
            }
        }
    }
}

/** A job in several places asks which one first, for each of its two actions. */
@Composable
private fun JobActions(
    job: BrandOpening,
    plan: CompanyPlanViewModel,
    onApply: (BrandOpeningPlace) -> Unit,
    navigate: (AppRoute) -> Unit,
    modifier: Modifier,
) {
    val only = job.places.singleOrNull()
    val ready = stringResource(R.string.brands_job_ready)

    if (only != null) {
        OutlinedButton(onClick = { onApply(only) }) { Text(stringResource(R.string.brands_job_apply)) }
    } else {
        PlacesMenu(job, onApply) { open -> OutlinedButton(onClick = open) { Text(stringResource(R.string.brands_job_apply)) } }
    }
    val hasFirstStep = plan.stop == CompanyPlanStop.Subscribe || plan.stop.needsAccount
    if (only != null || plan.isStarting || hasFirstStep) {
        CompanyPlanAction(plan, ready, navigate, modifier)
    } else {
        PlacesMenu(job, onPick = { plan.start(place = it.slug) }, modifier) { open ->
            Button(onClick = open, modifier = Modifier.fillMaxWidth()) { Text(ready) }
        }
    }
}

@Composable
private fun PlacesMenu(
    job: BrandOpening,
    onPick: (BrandOpeningPlace) -> Unit,
    modifier: Modifier = Modifier,
    button: @Composable (open: () -> Unit) -> Unit,
) {
    var isOpen by remember { mutableStateOf(false) }
    Box(modifier) {
        button { isOpen = true }
        DropdownMenu(expanded = isOpen, onDismissRequest = { isOpen = false }) {
            job.places.forEach { place ->
                DropdownMenuItem(
                    text = { Text(place.place ?: job.title) },
                    onClick = {
                        isOpen = false
                        onPick(place)
                    },
                )
            }
        }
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
