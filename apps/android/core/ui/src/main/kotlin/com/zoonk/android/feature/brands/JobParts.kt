package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.subscription.GateWords
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.api.models.BrandOpening
import com.zoonk.api.models.BrandOpeningSection

/** What a job's posting says in one of its sections; empty for one it doesn't have. */
fun BrandOpening.linesOf(kind: BrandOpeningSection.Kind): List<String> =
    sections.firstOrNull { it.kind == kind }?.lines.orEmpty().map { it.text }

/** What a job asks for, under the words that fit where it shows. */
@Composable
fun JobAsks(
    title: String,
    asks: List<String>,
) {
    if (asks.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        SectionHeader(title)
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            asks.forEachIndexed { index, ask ->
                if (index > 0) ListDivider()
                ListRow(headline = { Text(ask) })
            }
        }
    }
}

@Composable
fun ClosedJobNote() =
    Text(
        stringResource(R.string.brands_job_closed),
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )

@Composable
fun jobPlanNote(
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

/** The way to the company's other jobs, read only once [job] is closed; null while it's open, or with no other job. */
@Composable
fun otherJobs(
    job: BrandJob,
    isOpen: Boolean,
    app: AppContainer,
    navigator: AppNavigator,
): (() -> Unit)? {
    if (isOpen) return null
    val jobs by app.brands.jobs[job.brandSlug].collectShown()
    return { navigator.open(AppRoute.Brand(job.brandSlug)) }.takeIf { jobs.value.orEmpty().any { it.slug != job.slug } }
}

@Composable
fun OpenJobsButton(
    onClick: () -> Unit,
    modifier: Modifier,
) = Button(onClick = onClick, modifier = modifier) { Text(stringResource(R.string.brands_see_open_jobs)) }
