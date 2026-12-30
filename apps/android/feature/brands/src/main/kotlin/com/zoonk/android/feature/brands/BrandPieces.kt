package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.openWebPage
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.EmptyState
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.shareLink
import com.zoonk.android.ui.theme.zoonkType

/** A row's place in a list taken in order. */
@Composable
internal fun RowNumber(index: Int) = Text(formatNumber((index + 1).toDouble(), currentLocale()), style = MaterialTheme.zoonkType.data)

/** Who wrote the courses of a company that has no part in them. */
@Composable
internal fun ZoonkFact() =
    Row(
        Modifier.padding(vertical = FACT_ROOM),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        MarkIcon(R.drawable.ic_stat_zoonk, size = FACT_ICON)
        Text(stringResource(R.string.brands_courses_by_zoonk))
    }

/** What else there is to do with a page: send it to someone, or open it on the company's own site. */
@Composable
internal fun ProfileMenu(
    name: String,
    path: String,
    site: String?,
) {
    val context = LocalContext.current
    val language = currentLocale().language
    var open by remember { mutableStateOf(false) }
    Box {
        MoreButton(onClick = { open = true }, contentDescription = stringResource(R.string.brands_more_options))
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            MenuItem(R.string.brands_share, R.drawable.ic_share) {
                open = false
                context.shareLink(AppLink.webUrl(path, language), name)
            }
            site?.let {
                MenuItem(R.string.brands_own_site, R.drawable.ic_school) {
                    open = false
                    openWebPage(context, it)
                }
            }
        }
    }
}

/** [name] is what someone can follow to hear of the first one, unless [others] has something to open now. */
@Composable
internal fun NoJobs(
    name: String,
    others: CompanyJobs? = null,
) = EmptyState(
    title = stringResource(R.string.brands_jobs_empty),
    description = if (others == null) stringResource(R.string.brands_jobs_empty_follow, name) else null,
    icon = R.drawable.ic_work,
    action =
        others?.let {
            { OutlinedButton(onClick = it.onOpen) { Text(stringResource(R.string.brands_jobs_at, it.company)) } }
        },
)

/** What the company that makes a product hires for, when none of it is about the product. */
internal class CompanyJobs(
    val company: String,
    val onOpen: () -> Unit,
)

@Composable
internal fun NoPeople(
    company: String,
    isClaimed: Boolean,
    onOwnPage: () -> Unit,
    /** What the page is about, when it's one of the company's products. */
    product: String? = null,
) {
    EmptyState(
        title = stringResource(R.string.brands_people_empty),
        description =
            when {
                product != null -> stringResource(R.string.brands_people_empty_product, product)
                isClaimed -> stringResource(R.string.brands_people_empty_claimed, company)
                else -> stringResource(R.string.brands_people_empty_unclaimed, company)
            },
        icon = R.drawable.ic_group,
        action =
            if (isClaimed || product != null) {
                null
            } else {
                // Somebody who works there says so on their own page, which asks a guest to sign in first.
                { OutlinedButton(onClick = onOwnPage) { Text(stringResource(R.string.brands_add_to_page)) } }
            },
    )
}

/** Where a company takes its page over, which is a site of its own. */
internal const val BRANDS_URL = "https://brands.zoonk.com"
