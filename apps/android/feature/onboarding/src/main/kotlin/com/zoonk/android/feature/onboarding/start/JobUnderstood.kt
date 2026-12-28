package com.zoonk.android.feature.onboarding.start

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.brands.BrandJob
import com.zoonk.android.feature.brands.ClosedJobNote
import com.zoonk.android.feature.brands.CompanyPlanAction
import com.zoonk.android.feature.brands.CompanyPlanStop
import com.zoonk.android.feature.brands.CompanyPlanViewModel
import com.zoonk.android.feature.brands.CompanyPlanVisit
import com.zoonk.android.feature.brands.Fact
import com.zoonk.android.feature.brands.FactList
import com.zoonk.android.feature.brands.OpenJobsButton
import com.zoonk.android.feature.brands.companyPlanNote
import com.zoonk.android.feature.brands.mark
import com.zoonk.android.feature.brands.otherJobs
import com.zoonk.android.feature.subscription.GateWords
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.api.models.BrandOpening
import com.zoonk.api.models.BrandOpeningSection
import com.zoonk.api.models.NamedOpening
import com.zoonk.api.models.NamedOpeningCompany

/** A goal that names a job a company lists here: that job, with the plan everyone gets for it. */
@Composable
internal fun ColumnScope.JobUnderstood(
    named: NamedOpening,
    app: AppContainer,
    navigator: AppNavigator,
    /** Brings back the goal as we understood it. */
    onChange: () -> Unit,
) {
    val job = BrandJob(named.company.slug, named.opening.slug)
    val language = currentLocale().language
    val plan =
        viewModel(key = "job-${job.brandSlug}-${job.slug}") {
            CompanyPlanViewModel(createSavedStateHandle()) { agreed, _ -> app.brandRequests.prepare(job, agreed, language) }
        }
    CompanyPlanVisit(plan, named.company.mark, app, navigator)
    val isOpen = named.opening.isOpen && plan.stop != CompanyPlanStop.Closed
    JobUnderstood(named, isOpen, plan, navigator::open, onChange, onOtherJobs = otherJobs(job, isOpen, app, navigator))
}

@Composable
internal fun ColumnScope.JobUnderstood(
    named: NamedOpening,
    isOpen: Boolean,
    plan: CompanyPlanViewModel,
    navigate: (AppRoute) -> Unit,
    onChange: () -> Unit,
    onOtherJobs: (() -> Unit)?,
) {
    val opening = named.opening

    OnboardingHeading(stringResource(R.string.onboarding_understood_title))
    FactList(
        listOf<@Composable () -> Unit>(
            { Fact(stringResource(R.string.brands_job), opening.title) },
            { Fact(stringResource(R.string.brands_company)) { JobCompany(named.company) } },
        ),
    )
    JobAsks(opening)
    if (!isOpen) ClosedJobNote()

    OnboardingActions(note = if (isOpen) jobPlanNote(plan, named.company.name, opening.isPaidByCompany) else null) {
        TaskActions { main ->
            QuietAction(onClick = onChange, enabled = !plan.isStarting) { Text(stringResource(R.string.onboarding_fix_something)) }
            if (isOpen) {
                CompanyPlanAction(plan, stringResource(R.string.goal_box_submit), navigate, main)
            } else if (onOtherJobs != null) {
                OpenJobsButton(onOtherJobs, main)
            }
        }
    }
}

/** Enough of what it asks for to see it's the right job: its own page has the rest. */
@Composable
private fun JobAsks(opening: BrandOpening) {
    val asks =
        opening.sections
            .find { it.kind == BrandOpeningSection.Kind.ASKS }
            ?.lines
            .orEmpty()
            .take(SHOWN_ASKS)
    if (asks.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        SectionHeader(stringResource(R.string.brands_job_asks))
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            asks.forEachIndexed { index, ask ->
                if (index > 0) ListDivider()
                ListRow(headline = { Text(ask.text) })
            }
        }
    }
}

/** What stopped the plan, else what the company sees once it starts. */
@Composable
private fun jobPlanNote(
    plan: CompanyPlanViewModel,
    company: String,
    isPaidByCompany: Boolean,
): @Composable () -> Unit =
    companyPlanNote(plan.stop.takeIf { !plan.asksConsent }) ?: {
        GateWords(
            title = null,
            line = stringResource(if (isPaidByCompany) R.string.brands_job_paid_note else R.string.brands_job_note, company),
        )
    }

/** The company with the website it proved is its own, since a company writes its own name. */
@Composable
private fun JobCompany(company: NamedOpeningCompany) {
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
        CompanyMark(company.mark, size = companyMarkSize(28.dp))
        Column {
            Text(company.name, fontWeight = FontWeight.Medium, style = MaterialTheme.typography.bodyLarge)
            Text(company.domain, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

private const val SHOWN_ASKS = 5
