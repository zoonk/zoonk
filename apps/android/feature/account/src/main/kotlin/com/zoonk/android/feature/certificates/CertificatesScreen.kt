package com.zoonk.android.feature.certificates

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.hasContent
import com.zoonk.android.data.value
import com.zoonk.android.feature.certificates.CertificateGateSheet
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.goalSpokenName
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.DETAIL_PAGE_WIDTH
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.OwnedCertificate
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate

/**
 * Main's `/certificates`: every certificate the learner earned, newest first, each opening its page,
 * where one that needs a subscription shows the gate.
 */
@Composable
fun CertificatesScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val resource = app.certificates.certificates
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()

    val empty = state.hasContent && state.value.orEmpty().isEmpty()

    PageScaffold(
        onBack = { navigator.back() },
        title = { Text(stringResource(R.string.certificates_title), maxLines = 1, overflow = TextOverflow.Ellipsis) },
        columnWidth = DETAIL_PAGE_WIDTH,
        bottomBar =
            if (empty) {
                {
                    TaskActions { main ->
                        Button(onClick = { navigator.showRoot(AppTab.Today) }, modifier = main) {
                            Text(stringResource(R.string.certificates_continue_learning))
                        }
                    }
                }
            } else {
                null
            },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when (state) {
                is LoadState.Loaded, LoadState.Empty -> {
                    BeforeFold { beforeFold ->
                        LazyColumn(beforeFold.centeredColumn(DETAIL_PAGE_WIDTH), contentPadding = pagePadding()) {
                            certificates(app, navigator, state.value.orEmpty())
                        }
                    }
                }

                is LoadState.Failed -> {
                    LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } })
                }

                else -> {
                    PageLoading()
                }
            }
        }
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.certificates(
    app: AppContainer,
    navigator: AppNavigator,
    certificates: List<OwnedCertificate>,
) {
    item(key = "header", contentType = "header") {
        Text(stringResource(R.string.certificates_title), Modifier.pageTitle(), style = MaterialTheme.typography.headlineMedium)
    }

    if (certificates.isEmpty()) {
        item(key = "empty", contentType = "empty") { Empty(app) }
        return
    }

    items(certificates, key = { it.code }, contentType = { "certificate" }) { certificate ->
        var gated by rememberSaveable { mutableStateOf(false) }
        Column(Modifier.bleed(LIST_ITEM_INSET).padding(top = if (certificate == certificates.first()) 16.dp else 0.dp)) {
            if (certificate != certificates.first()) ListDivider()
            CertificateRow(app, certificate) {
                if (certificate.locked) gated = true else navigator.open(AppRoute.Certificate(certificate.code))
            }
        }
        if (gated) CertificateGateSheet(onSubscribe = { navigator.open(AppRoute.Subscription) }, onDismiss = { gated = false })
    }
}

/** Main's `CertificateItem`: its thumbnail (a blank sheet while it needs a subscription), its name, and its level and date. */
@Composable
private fun CertificateRow(
    app: AppContainer,
    certificate: OwnedCertificate,
    onOpen: () -> Unit,
) {
    val name = certificate.naming

    ListRow(
        headline = { Text(name.rowName()) },
        onClick = onOpen,
        supporting = { Text(name.rowLine()) },
        leading = {
            if (name.locked) {
                BlankCertificate(name, Modifier.width(THUMB_WIDTH), corner = THUMB_CORNER, compact = true)
            } else {
                CertificatePicture(
                    certificate.pictureUrl,
                    app.images,
                    contentDescription = null,
                    Modifier.width(THUMB_WIDTH),
                    corner = THUMB_CORNER,
                )
            }
        },
    )
}

/** Main's empty page: the certificate each active goal will earn, drawn blank over how much of its plan is done. */
@Composable
private fun Empty(app: AppContainer) {
    val goals by app.certificates.goals.collectShown()
    val upNext = certificateUpNext(goals.value.orEmpty())

    if (upNext.isEmpty()) {
        Column(Modifier.padding(top = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            MarkIcon(R.drawable.ic_workspace_premium, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(
                stringResource(R.string.certificates_empty_title),
                Modifier.semantics { heading() },
                style = MaterialTheme.typography.titleMedium,
            )
        }
        return
    }

    val label = stringResource(R.string.certificates_your_next)
    Column(
        Modifier.padding(top = 24.dp).widthIn(max = NEXT_WIDTH).semantics { contentDescription = label },
        verticalArrangement = Arrangement.spacedBy(48.dp),
    ) {
        upNext.forEach { NextCertificate(it) }
    }
}

/** Main's `NextCertificate`: the certificate a goal will earn, its name still to come, over how much of its plan is done. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun NextCertificate(item: CertificateUpNext) {
    val locale = currentLocale()
    val goal = item.goal
    val spoken = goalSpokenName(goal.displayName, goal.targetLanguage, goal.targetRegion)

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        AheadCertificate(goal.displayName, Modifier.semantics { contentDescription = spoken })
        item.progress?.let { progress ->
            val share = shownShare(progress)
            val end = goal.targetDate ?: goal.plan?.endDate
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                FlowRow(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                    itemVerticalAlignment = Alignment.Bottom,
                ) {
                    Readout(
                        stringResource(R.string.certificates_plan_share, formatPercent(share, locale)),
                        Modifier.padding(end = 12.dp),
                        style = MaterialTheme.typography.displaySmall,
                    )
                    end?.let {
                        Text(
                            formatDate(it.toJavaLocalDate(), locale, DateStyle.Short),
                            Modifier.padding(bottom = 4.dp),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.zoonkType.data,
                        )
                    }
                }
                Meter(share.toFloat(), height = 8.dp)
            }
        }
    }
}

/** A begun plan reads at least 1%, and its meter shows a sliver. */
private fun shownShare(share: Double): Double = if (share > 0) maxOf(share, SMALLEST_SHOWN_SHARE) else 0.0

/** Main's `CertificateDrawing` in its `ahead` tone: the sheet in the page's muted ink, a line where the name and date will go. */
@Composable
private fun AheadCertificate(
    title: String,
    modifier: Modifier = Modifier,
) {
    val line = MaterialTheme.colorScheme.outlineVariant
    val rule = MaterialTheme.colorScheme.surfaceContainerHighest
    val outer = RoundedCornerShape(ZoonkRadius.xl)
    val density = LocalDensity.current

    BoxWithConstraints(
        modifier
            .fillMaxWidth()
            .aspectRatio(SHEET_RATIO)
            .clip(outer)
            .background(MaterialTheme.colorScheme.surfaceVariant)
            .border(1.dp, line, outer),
    ) {
        val unit = maxWidth / 100
        val type = { share: Float -> with(density) { (unit * share).toSp() } }
        val inner = RoundedCornerShape(unit * 1.5f)
        Column(
            Modifier
                .padding(unit * 3)
                .fillMaxSize()
                .clip(inner)
                .border(1.dp, line, inner)
                .padding(horizontal = unit * 6)
                .clearAndSetSemantics {},
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Icon(painterResource(R.drawable.ic_workspace_premium), null, Modifier.size(unit * 10), tint = MaterialTheme.zoonk.faint)
            Text(
                stringResource(R.string.certificates_of_completion),
                Modifier.padding(top = unit * 2.5f),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                fontSize = type(3.2f),
                fontWeight = FontWeight.Medium,
                lineHeight = type(3.2f),
            )
            Box(
                Modifier
                    .padding(
                        top = unit * 4.5f,
                        bottom = unit * 2,
                    ).fillMaxWidth(0.5f)
                    .height(unit * 2.4f)
                    .clip(CircleShape)
                    .background(rule),
            )
            Text(
                title,
                Modifier.padding(top = unit * 1.5f),
                fontSize = type(4.4f),
                fontWeight = FontWeight.Medium,
                lineHeight = type(5.5f),
                textAlign = TextAlign.Center,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            Box(
                Modifier
                    .padding(top = unit * 4)
                    .fillMaxWidth(0.33f)
                    .height(unit * 2.4f)
                    .clip(CircleShape)
                    .background(rule),
            )
        }
    }
}

private const val SMALLEST_SHOWN_SHARE = 0.01
private const val SHEET_RATIO = 297f / 210f
private val NEXT_WIDTH = 576.dp

/** Main's `w-18` thumbnail, its sheet's corners `rounded-[4px]`. */
private val THUMB_WIDTH = 72.dp
private val THUMB_CORNER = 4.dp
