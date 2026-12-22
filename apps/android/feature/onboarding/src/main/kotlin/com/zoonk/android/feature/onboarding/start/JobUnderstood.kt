package com.zoonk.android.feature.onboarding.start

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.brands.BrandJob
import com.zoonk.android.feature.brands.CompanyPlanAction
import com.zoonk.android.feature.brands.CompanyPlanStop
import com.zoonk.android.feature.brands.CompanyPlanViewModel
import com.zoonk.android.feature.brands.CompanyPlanVisit
import com.zoonk.android.feature.brands.Fact
import com.zoonk.android.feature.brands.FactList
import com.zoonk.android.feature.brands.JobAsks
import com.zoonk.android.feature.brands.JobNote
import com.zoonk.android.feature.brands.companyPlanNote
import com.zoonk.android.feature.brands.mark
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.format.currentLocale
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
            CompanyPlanViewModel(createSavedStateHandle()) { agreed -> app.brandRequests.prepare(job, agreed, language) }
        }
    CompanyPlanVisit(plan, named.company.mark, app, navigator)
    JobUnderstood(named, plan, navigator::open, onChange)
}

@Composable
internal fun ColumnScope.JobUnderstood(
    named: NamedOpening,
    plan: CompanyPlanViewModel,
    navigate: (AppRoute) -> Unit,
    onChange: () -> Unit,
) {
    val opening = named.opening
    val isOpen = opening.isOpen && plan.stop != CompanyPlanStop.Closed

    OnboardingHeading(stringResource(R.string.onboarding_understood_title))
    FactList(
        listOf<@Composable () -> Unit>(
            { Fact(stringResource(R.string.brands_job), opening.title) },
            { Fact(stringResource(R.string.brands_company)) { JobCompany(named.company) } },
        ),
    )
    JobAsks(stringResource(R.string.brands_job_asks), opening.asks)
    JobNote(named.company.name, isOpen)

    OnboardingActions(note = companyPlanNote(plan.stop.takeIf { !plan.asksConsent })) {
        TaskActions { main ->
            QuietAction(onClick = onChange, enabled = !plan.isStarting) { Text(stringResource(R.string.onboarding_fix_something)) }
            if (isOpen) CompanyPlanAction(plan, stringResource(R.string.goal_box_submit), navigate, main)
        }
    }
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
