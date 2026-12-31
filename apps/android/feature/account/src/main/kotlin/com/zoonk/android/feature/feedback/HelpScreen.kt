package com.zoonk.android.feature.feedback

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.openWebPage
import com.zoonk.android.feature.social.SocialNetwork
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.PageHeader
import com.zoonk.android.ui.components.SheetRow
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.PAGE_GAP
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.theme.zoonkType

/** Main's help page: a message to the team, then where else to find Zoonk. */
@Composable
fun HelpScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val portuguese = currentLocale().language == "pt"

    val form =
        viewModel { FeedbackViewModel(app.feedback, FeedbackTarget(screen = "support"), handle = createSavedStateHandle(), topics = true) }
    val accountEmail = accountEmail(app)

    PageScaffold(
        onBack = { navigator.back() },
        title = { Text(stringResource(R.string.account_menu_help)) },
        columnWidth = 640.dp,
        bottomBar = { TaskActions { main -> SendButton(form, accountEmail, main) } },
    ) { padding ->
        Box(
            modifier =
                Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .consumeWindowInsets(padding)
                    .imePadding()
                    .verticalScroll(rememberBarScrollState()),
            contentAlignment = Alignment.TopCenter,
        ) {
            Column(
                modifier =
                    Modifier
                        .widthIn(max = 640.dp)
                        .fillMaxWidth()
                        .padding(horizontal = pageMargin())
                        .padding(top = pagePadding().calculateTopPadding(), bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(PAGE_GAP),
            ) {
                PageHeader(stringResource(R.string.account_menu_help), stringResource(R.string.feedback_help_by_email))

                FeedbackForm(form, accountEmail)

                FollowZoonkRow(portuguese)
            }
        }
    }
}

@Composable
private fun FollowZoonkRow(portuguese: Boolean) {
    val context = LocalContext.current
    val count = pluralStringResource(R.plurals.feedback_follow_places, SOCIALS.size, formatNumber(SOCIALS.size.toDouble(), currentLocale()))

    SheetRow(
        icon = R.drawable.ic_alternate_email,
        title = stringResource(R.string.feedback_follow_zoonk),
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        trailing = { Text(count, style = MaterialTheme.zoonkType.data) },
    ) {
        Column {
            SOCIALS.forEachIndexed { index, social ->
                if (index > 0) ListDivider()
                ListRow(
                    headline = { Text(social.label?.let { stringResource(it) } ?: social.name) },
                    modifier = Modifier.bleed(LIST_ITEM_INSET),
                    onClick = { openWebPage(context, if (portuguese) social.urlPt else social.url) },
                    leading = { MarkIcon(social.icon) },
                    trailing = { MarkIcon(R.drawable.ic_open_in_new, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
                )
            }
        }
    }
}

private data class Social(
    val name: String,
    @param:DrawableRes val icon: Int,
    val url: String,
    val urlPt: String = url,
    @param:StringRes val label: Int? = null,
) {
    constructor(network: SocialNetwork, url: String, urlPt: String = url) : this(network.label, network.icon, url, urlPt)
}

/** Where Zoonk posts: the blog, then `getSocialProfiles` in its order, with the Brazilian profiles in Portuguese. */
private val SOCIALS =
    listOf(
        Social("Blog", R.drawable.ic_article, AppLink.BLOG_URL, label = R.string.search_blog),
        Social(SocialNetwork.X, "https://x.com/zoonkcom", "https://x.com/zoonkbr"),
        Social(SocialNetwork.LinkedIn, "https://www.linkedin.com/company/zoonk"),
        Social(SocialNetwork.GitHub, "https://github.com/zoonk"),
        Social(SocialNetwork.Instagram, "https://www.instagram.com/zoonkcom", "https://www.instagram.com/zoonkbr"),
        Social(SocialNetwork.YouTube, "https://www.youtube.com/@zoonkcom", "https://www.youtube.com/@zoonkbr"),
        Social(SocialNetwork.Threads, "https://www.threads.net/@zoonkcom", "https://www.threads.net/@zoonkbr"),
        Social(SocialNetwork.Reddit, "https://www.reddit.com/r/zoonk", "https://www.reddit.com/r/ZoonkBrasil"),
        Social(SocialNetwork.TikTok, "https://www.tiktok.com/@zoonkcom", "https://www.tiktok.com/@zoonkbr"),
        Social(SocialNetwork.Facebook, "https://www.facebook.com/zoonkcom", "https://www.facebook.com/zoonkbr"),
    )
