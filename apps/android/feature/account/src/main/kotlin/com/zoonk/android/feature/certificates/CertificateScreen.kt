package com.zoonk.android.feature.certificates

import androidx.annotation.DrawableRes
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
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
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.openWebPage
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.TrackShown
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.catalog.courseLevelName
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DetailRow
import com.zoonk.android.ui.components.EmptyState
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.DETAIL_PAGE_WIDTH
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.PageWithSupportingPane
import com.zoonk.android.ui.scaffold.TrackBarEdge
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.OwnedCertificate
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate

/**
 * Main's `/c/<code>` for its owner: the certificate's headline, Share, Print, Download and Add to
 * LinkedIn, its picture, its details (the name, with Change, and the link, with Copy), what it
 * means and what it covers, or, without a subscription, the gate. It reads the learner's list, so a
 * rename or a subscription shows here at once, and a locked one, which the public read refuses,
 * shows at all.
 */
@Composable
fun CertificateScreen(
    code: String,
    app: AppContainer,
    navigator: AppNavigator,
    claim: AppRoute.ClaimedCertificates? = null,
) {
    val resource = app.certificates.certificates
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    val wanted = normalizeCertificateCode(code)
    val certificate = state.value?.find { it.code == wanted }
    CertificateClaimArrival(claim, listOfNotNull(certificate), app, navigator)
    val actions = rememberCertificateActions(app)

    PageScaffold(
        onBack = { navigator.back() },
        title = { Text(stringResource(R.string.certificates_certificate)) },
        columnWidth = DETAIL_PAGE_WIDTH,
        bottomBar =
            if (certificate?.locked == true) {
                {
                    TaskActions { main ->
                        Button(onClick = { navigator.open(AppRoute.Subscription) }, modifier = main) {
                            Text(stringResource(R.string.subscription_subscribe))
                        }
                    }
                }
            } else {
                null
            },
    ) { padding ->
        Box(
            Modifier
                .fillMaxSize()
                .padding(padding)
                .consumeWindowInsets(padding)
                .imePadding(),
        ) {
            when {
                certificate?.locked == true -> {
                    CertificateGate(certificate)
                }

                certificate != null -> {
                    Certificate(app, certificate, actions)
                }

                state is LoadState.Failed -> {
                    LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } })
                }

                state is LoadState.Loaded || state == LoadState.Empty -> {
                    CertificateNotFound(onGoHome = { navigator.showRoot(AppTab.Today) })
                }

                else -> {
                    PageLoading()
                }
            }
        }
    }
}

/**
 * Main's page, in its order: the headline, what the learner can do with it, the picture, the
 * details, what it means and what it covers, which on an open book take the page after the fold.
 */
@Composable
private fun Certificate(
    app: AppContainer,
    certificate: OwnedCertificate,
    actions: CertificateActions,
) {
    // Above both layouts: folding moves the details between the one column and the page after the fold, and each keeps its scroll.
    val name = certificateNameModel(app)
    var linkedIn by rememberSaveable { mutableStateOf(false) }
    val pageScroll = rememberScrollState()
    val detailsScroll = rememberScrollState()
    val details =
        @Composable { modifier: Modifier ->
            Column(modifier) {
                CertificateDetails(certificate, name, actions)
                CertificateMeaning(certificate, Modifier.padding(top = 32.dp))
                CertificateCovered(certificate, Modifier.padding(top = 32.dp))
            }
        }

    PageWithSupportingPane(
        supportingPane = { DetailColumn(detailsScroll) { details(Modifier) } },
        panesTouch = true,
        atFoldOnly = true,
    ) { detailsBeside ->
        DetailColumn(pageScroll) {
            CertificateIntro(certificate)
            OwnerActions(certificate, actions, name, Modifier.padding(top = 24.dp)) { linkedIn = true }
            certificate.imageUrls?.let { pictures ->
                val context = LocalContext.current
                val open = { openWebPage(context, pictures.print.toString()) }
                val label = stringResource(R.string.certificates_see_full)
                CertificatePicture(
                    certificate.pictureUrl,
                    app.images,
                    certificate.pictureLabel(),
                    Modifier.padding(top = 32.dp).fillMaxWidth().clickable(onClickLabel = label, onClick = open),
                )
                TextButton(onClick = open, trailingIcon = { ButtonIcon(R.drawable.ic_north_east) }, edge = ButtonEdge.Start) {
                    Text(label)
                }
            }
            if (!detailsBeside) details(Modifier.padding(top = 28.dp))
        }
    }

    if (linkedIn) LinkedInSheet(certificate, onCopy = actions::copy, onDismiss = { linkedIn = false })
}

/** Main's `CertificateGate`: without a subscription, the gate is the page, and the blank sheet under it says which certificate is waiting. */
@Composable
private fun CertificateGate(certificate: OwnedCertificate) {
    TrackShown(AnalyticsEvent.SubscriptionGateShown)
    BeforeFold { beforeFold ->
        DetailColumn(rememberScrollState(), beforeFold) {
            PageTitleRow(stringResource(R.string.certificates_gate_title))
            BlankCertificate(certificate.naming, Modifier.padding(top = 24.dp).fillMaxWidth())
        }
    }
}

@Composable
private fun DetailColumn(
    scroll: ScrollState,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    TrackBarEdge(scroll)
    Column(
        modifier
            .verticalScroll(scroll)
            .centeredColumn(DETAIL_PAGE_WIDTH)
            .padding(pagePadding()),
        content = content,
    )
}

/** Main's `CertificateNotFound`. */
@Composable
private fun CertificateNotFound(onGoHome: () -> Unit) {
    BeforeFold { beforeFold ->
        DetailColumn(rememberScrollState(), beforeFold) {
            Text(stringResource(R.string.certificates_not_found), Modifier.pageTitle(), style = MaterialTheme.typography.displaySmall)
            Text(
                stringResource(R.string.certificates_check_the_link, EXAMPLE_LINK),
                Modifier.padding(top = 10.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.zoonkType.lead,
            )
            OutlinedButton(onClick = onGoHome, modifier = Modifier.padding(top = 24.dp).fillMaxWidth(), size = ButtonSize.Large) {
                Text(stringResource(R.string.not_found_go_home))
            }
        }
    }
}

/** Word joiners after the slashes and non-breaking hyphens keep the example link on one line. */
private const val EXAMPLE_LINK = "zoonk.com/\u2060c/\u2060K7QF\u20112M9X\u2011HD4P"

/** Main's `CertificateIntro`. */
@Composable
private fun CertificateIntro(certificate: OwnedCertificate) {
    Column {
        Row(
            Modifier.padding(bottom = 14.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(
                painterResource(R.drawable.ic_verified),
                contentDescription = null,
                modifier = Modifier.size(16.dp),
                tint = MaterialTheme.colorScheme.tertiary,
            )
            Text(
                stringResource(R.string.certificates_verified),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        Text(certificate.sentence(), Modifier.pageTitle(), style = MaterialTheme.typography.displaySmall)
        Text(
            stringResource(
                R.string.certificates_issued_on,
                formatDate(certificate.completedOn.toJavaLocalDate(), currentLocale(), DateStyle.LongYear),
            ),
            Modifier.padding(top = 10.dp),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.zoonkType.lead,
        )
    }
}

/** Main's `CertificateOwnerActions`: Share leads; without a name, the name comes first. */
@Composable
private fun OwnerActions(
    certificate: OwnedCertificate,
    actions: CertificateActions,
    name: CertificateNameModel,
    modifier: Modifier = Modifier,
    onAddToLinkedIn: () -> Unit,
) {
    val fileName = certificate.fileName()
    val caption = certificate.caption()

    when {
        certificate.recipientName == null -> {
            CertificateNameField(current = null, name, modifier)
        }

        else -> {
            CertificateActionLayout(modifier) {
                Button(
                    onClick = { actions.share(certificate, fileName, caption) },
                    enabled = actions.busy == null,
                    busy = actions.busy == CertificateAction.Share,
                    leadingIcon = { ButtonIcon(R.drawable.ic_share) },
                    size = ButtonSize.Large,
                ) {
                    ActionText(stringResource(R.string.certificates_share))
                }
                OutlinedButton(
                    onClick = { actions.print(certificate, fileName) },
                    enabled = actions.busy == null,
                    busy = actions.busy == CertificateAction.Print,
                    leadingIcon = { ButtonIcon(R.drawable.ic_print) },
                    size = ButtonSize.Large,
                ) {
                    ActionText(stringResource(R.string.certificates_print))
                }
                OutlinedButton(
                    onClick = { actions.download(certificate, fileName) },
                    enabled = actions.busy == null,
                    busy = actions.busy == CertificateAction.Download,
                    leadingIcon = { ButtonIcon(R.drawable.ic_download) },
                    size = ButtonSize.Large,
                ) {
                    ActionText(stringResource(R.string.certificates_download))
                }
                OutlinedButton(
                    onClick = onAddToLinkedIn,
                    leadingIcon = { ButtonIcon(R.drawable.ic_brand_linkedin) },
                    size = ButtonSize.Large,
                ) {
                    ActionText(stringResource(R.string.certificates_add_to_linkedin))
                }
            }
        }
    }
}

@Composable
private fun ActionText(text: String) = Text(text, textAlign = TextAlign.Center)

@Composable
private fun CertificateActionLayout(
    modifier: Modifier,
    content: @Composable () -> Unit,
) {
    Layout(content, modifier) { buttons, constraints ->
        val gap = 8.dp.roundToPx()
        val width = constraints.maxWidth
        val half = (width - gap) / 2
        val (share, print, download, linkedIn) = buttons
        val files = listOf(print, download)
        val natural = buttons.map { it.maxIntrinsicWidth(Constraints.Infinity) }
        val rows =
            when {
                natural.sum() + gap * (buttons.size - 1) <= width -> {
                    listOf(buttons.zip(natural) { button, size -> button.measure(Constraints.fixedWidth(size)) })
                }

                files.all { it.maxIntrinsicWidth(Constraints.Infinity) <= half } -> {
                    listOf(
                        listOf(share.measure(Constraints.fixedWidth(width))),
                        files.map { it.measure(Constraints.fixedWidth(half)) },
                        listOf(linkedIn.measure(Constraints.fixedWidth(width))),
                    )
                }

                else -> {
                    buttons.map { listOf(it.measure(Constraints.fixedWidth(width))) }
                }
            }
        val height = rows.sumOf { row -> row.maxOf { it.height } } + gap * (rows.size - 1)
        layout(width, height) {
            var y = 0
            for (row in rows) {
                var x = 0
                for (button in row) {
                    button.placeRelative(x, y)
                    x += button.width + gap
                }
                y += row.maxOf { it.height } + gap
            }
        }
    }
}

/**
 * Main's `CertificateDetails`, the picture's text equivalent: the name with Change, what was done,
 * the ID and the link with Copy. A locked one shows what was done, without the ID or the link.
 */
@Composable
private fun CertificateDetails(
    certificate: OwnedCertificate,
    name: CertificateNameModel,
    actions: CertificateActions,
    modifier: Modifier = Modifier,
) {
    val recipient = certificate.recipientName
    val url = certificate.url.takeUnless { certificate.locked }

    Column(modifier) {
        Text(
            stringResource(R.string.certificates_details),
            Modifier.padding(bottom = 6.dp).semantics { heading() },
            style = MaterialTheme.zoonkType.sectionTitle,
        )
        if (recipient != null && url != null) {
            if (name.changing) {
                HorizontalDivider()
                CertificateNameField(recipient, name, Modifier.padding(vertical = 12.dp))
            } else {
                DetailRow(stringResource(R.string.certificates_recipient_name), recipient) {
                    TextButton(onClick = { name.change(recipient) }, size = ButtonSize.Small) {
                        Text(stringResource(R.string.certificates_change))
                    }
                }
            }
        }
        certificateFacts(certificate).forEach { (label, value, mono) -> DetailRow(label, value, mono) }
        if (url != null) {
            DetailRow(stringResource(R.string.certificates_detail_link), url.host.removePrefix("www.") + url.path, mono = true) {
                TextButton(onClick = { actions.copy(url.toString(), R.string.certificates_link_copied) }, size = ButtonSize.Small) {
                    Text(stringResource(R.string.certificates_copy))
                }
            }
            HorizontalDivider()
            Text(
                stringResource(R.string.certificates_link_note),
                Modifier.padding(top = 10.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

private data class CertificateFact(
    val label: String,
    val value: String,
    val mono: Boolean,
)

@Composable
private fun certificateFacts(certificate: OwnedCertificate): List<CertificateFact> {
    val locale = currentLocale()

    fun number(value: Long) = formatNumber(value.toDouble(), locale)

    return listOfNotNull(
        certificate.courseLevel?.let { courseLevelName(it.value) }?.let {
            CertificateFact(stringResource(R.string.certificates_detail_level), it, mono = false)
        },
        CertificateFact(
            stringResource(R.string.certificates_detail_completed),
            formatDate(certificate.completedOn.toJavaLocalDate(), locale, DateStyle.LongYear),
            mono = true,
        ),
        certificate.lessonsStudied?.takeIf { it > 0 }?.let {
            CertificateFact(stringResource(R.string.certificates_detail_lessons_studied), number(it), mono = true)
        },
        certificate.lessonsTestedOut?.takeIf { it > 0 }?.let {
            CertificateFact(stringResource(R.string.certificates_detail_passed_by_test), number(it), mono = true)
        },
        certificate.minutes?.takeIf { it > 0 }?.let {
            CertificateFact(
                stringResource(R.string.certificates_detail_study_time),
                stringResource(
                    R.string.certificates_about_duration,
                    formatDuration(roundStudyMinutes(it) * SECONDS_PER_MINUTE, locale),
                ),
                mono = true,
            )
        },
        if (certificate.locked) {
            null
        } else {
            CertificateFact(stringResource(R.string.certificates_detail_id), formatCertificateCode(certificate.code), mono = true)
        },
    )
}

/** Main's `CertificateMeaning`: how Zoonk decides to issue this kind of certificate, and what it isn't. */
@Composable
private fun CertificateMeaning(
    certificate: OwnedCertificate,
    modifier: Modifier = Modifier,
) {
    val nameNote = stringResource(R.string.certificates_meaning_name)
    val paragraphs =
        if (certificate.kind == OwnedCertificate.Kind.LANGUAGE_LEVEL) {
            listOf(
                stringResource(R.string.certificates_meaning_language),
                "${stringResource(R.string.certificates_meaning_cefr)} $nameNote",
            )
        } else {
            listOf(
                stringResource(
                    if (certificate.courseLevel !=
                        null
                    ) {
                        R.string.certificates_meaning_level
                    } else {
                        R.string.certificates_meaning_plan
                    },
                ),
                "${stringResource(R.string.certificates_meaning_record)} $nameNote",
            )
        }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
            stringResource(R.string.certificates_meaning_title),
            Modifier.semantics { heading() },
            style = MaterialTheme.typography.titleLarge,
        )
        paragraphs.forEach {
            Text(
                it,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyLarge.copy(fontSize = 15.sp, lineHeight = 24.sp),
            )
        }
    }
}

/** Main's `CertificateCovered`: a course's topics, counted, or what a language level's learner can do. */
@Composable
private fun CertificateCovered(
    certificate: OwnedCertificate,
    modifier: Modifier = Modifier,
) {
    val course = certificate.kind == OwnedCertificate.Kind.COURSE
    val items = if (course) certificate.topics else certificate.canDo
    if (items.isEmpty()) return

    Column(modifier) {
        Row(Modifier.semantics(mergeDescendants = true) { heading() }, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                stringResource(if (course) R.string.certificates_topics_covered else R.string.certificates_can_do),
                Modifier.alignByBaseline(),
                style = MaterialTheme.typography.titleMedium.copy(fontSize = 15.sp, fontWeight = FontWeight.SemiBold, lineHeight = 21.sp),
            )
            if (course) {
                Text(
                    formatNumber(items.size.toDouble(), currentLocale()),
                    Modifier.alignByBaseline(),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.zoonkType.data,
                )
            }
        }
        Column(Modifier.padding(top = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items.forEach { item ->
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    StatusMark(MarkStatus.Done)
                    // bodyLarge's line is the mark's box, so the check sits on the first line at any font size.
                    Text(item, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge.copy(fontSize = 15.sp))
                }
            }
        }
    }
}

/** Main's `roundStudyMinutes`: the plan's estimate, so whole hours past the first one. */
internal fun roundStudyMinutes(minutes: Long): Long =
    if (minutes < MINUTES_PER_HOUR) minutes else Math.round(minutes / MINUTES_PER_HOUR.toDouble()) * MINUTES_PER_HOUR

private const val MINUTES_PER_HOUR = 60
private const val SECONDS_PER_MINUTE = 60
