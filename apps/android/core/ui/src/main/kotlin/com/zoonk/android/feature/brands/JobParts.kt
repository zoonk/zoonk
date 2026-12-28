package com.zoonk.android.feature.brands

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.BrandTab
import com.zoonk.android.ui.components.Button

@Composable
fun ClosedJobNote() =
    Text(
        stringResource(R.string.brands_job_closed),
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )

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
    return { navigator.open(AppRoute.Brand(job.brandSlug, BrandTab.Jobs)) }.takeIf { jobs.value.orEmpty().any { it.slug != job.slug } }
}

@Composable
fun OpenJobsButton(
    onClick: () -> Unit,
    modifier: Modifier,
) = Button(onClick = onClick, modifier = modifier) { Text(stringResource(R.string.brands_see_open_jobs)) }
