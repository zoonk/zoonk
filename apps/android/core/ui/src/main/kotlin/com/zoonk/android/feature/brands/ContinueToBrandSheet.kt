package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.openWebPage
import com.zoonk.android.data.SessionState
import com.zoonk.android.feature.account.AccountAvatar
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LinkText
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.statusLink
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.api.models.MeUser

/** Main's `/continue`: asked once per company, before someone first learns with one that sees who its learners are. */
@Composable
internal fun ContinueToBrandSheet(
    plan: CompanyPlanViewModel,
    company: BrandMark,
    isHiring: Boolean,
    app: AppContainer,
) {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val user = (session as? SessionState.SignedIn)?.account?.user ?: return
    ContinueToBrandSheet(
        company = company,
        isHiring = isHiring,
        user = user,
        isStarting = plan.isStarting,
        stop = plan.stop,
        onContinue = { plan.start(agreed = true) },
        onDismiss = plan::dismissConsent,
    )
}

@Composable
fun ContinueToBrandSheet(
    company: BrandMark,
    isHiring: Boolean,
    user: MeUser,
    isStarting: Boolean,
    stop: CompanyPlanStop?,
    onContinue: () -> Unit,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    val language = currentLocale().language
    val firstName = user.name.trim().substringBefore(' ')

    TitledSheet(
        // An account made with an emailed code has no name yet.
        title =
            if (firstName.isEmpty()) {
                stringResource(R.string.brands_continue_to_unnamed, company.name)
            } else {
                stringResource(R.string.brands_continue_to, company.name, firstName)
            },
        onDismiss = onDismiss,
        mark = { CompanyMark(company, size = companyMarkSize(56.dp)) },
        line = company.website,
        footer = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                companyPlanNote(stop)?.let { note -> Box(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) { note() } }
                TextButton(onClick = onDismiss, modifier = Modifier.fillMaxWidth(), enabled = !isStarting) {
                    Text(stringResource(R.string.brands_cancel))
                }
                Button(onClick = onContinue, modifier = Modifier.fillMaxWidth(), busy = isStarting, size = ButtonSize.Large) {
                    Text(stringResource(R.string.brands_continue))
                }
            }
        },
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            SectionHeader(stringResource(R.string.brands_company_sees, company.name))
            Column(Modifier.bleed(LIST_ITEM_INSET)) {
                // The learner's picture is wider than a symbol, so every row's words start after its width.
                val markWidth = AVATAR_SIZE * glyphScale()
                val username = user.username?.let { "@$it" }
                val name = user.name.trim().ifEmpty { username }
                if (name != null) {
                    SeenRow(name, detail = username.takeIf { it != name }) { AccountAvatar(user, markWidth) }
                    ListDivider()
                }
                // The company sees the picture too, so without a name to sit beside, it goes with the email.
                SeenRow(user.email) {
                    if (name == null && user.image != null) AccountAvatar(user, markWidth) else SeenIcon(R.drawable.ic_mail)
                }
                ListDivider()
                SeenRow(stringResource(R.string.brands_sees_asks, company.name)) { SeenIcon(R.drawable.ic_chat_bubble) }
                ListDivider()
                if (isHiring) {
                    SeenRow(stringResource(R.string.brands_sees_jobs)) { SeenIcon(R.drawable.ic_work) }
                    ListDivider()
                }
                SeenRow(stringResource(R.string.brands_sees_progress)) { SeenIcon(R.drawable.ic_bar_chart) }
            }
        }
        val privacy = stringResource(R.string.brands_privacy)
        LinkText(
            buildAnnotatedString {
                append(stringResource(R.string.brands_can_email, company.name))
                append(" ")
                append(statusLink(privacy) { openWebPage(context, AppLink.webUrl(PRIVACY_WITH_COMPANIES, language)) })
            },
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

@Composable
private fun SeenRow(
    text: String,
    detail: String? = null,
    mark: @Composable () -> Unit,
) = ListRow(
    headline = { Text(text) },
    leading = mark,
    leadingIsGlyph = false,
    meta = detail?.let { { Text(it) } },
)

@Composable
private fun SeenIcon(icon: Int) = Box(Modifier.seenMark(), contentAlignment = Alignment.Center) { MarkIcon(icon) }

@Composable
private fun Modifier.seenMark(): Modifier = size(AVATAR_SIZE * glyphScale())

private val AVATAR_SIZE = 24.dp

/** The policy's section on what companies see. */
private const val PRIVACY_WITH_COMPANIES = "/privacy#companies"
