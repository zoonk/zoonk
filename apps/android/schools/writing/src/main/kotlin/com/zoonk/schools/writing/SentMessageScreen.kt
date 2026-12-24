package com.zoonk.schools.writing

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.collectShown
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.format.languageName
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AnswerChoice
import com.zoonk.schools.api.models.DeliveryState
import com.zoonk.schools.api.models.SeeSentMessageOutput
import com.zoonk.schools.api.models.SeeSentMessageOutputFamiliesInner
import com.zoonk.schools.data.WritingStore
import com.zoonk.schools.navigation.SentMessagePage
import com.zoonk.schools.ui.Face
import com.zoonk.schools.ui.audienceName
import kotlinx.coroutines.launch
import com.zoonk.android.R as ZoonkR

private val PAGE_WIDTH = 640.dp

/** A message to many: what was said, what each family answered, and whom it never reached. */
@Composable
internal fun SentMessageScreen(
    page: SentMessagePage,
    store: WritingStore,
    onTalk: (deliveryId: String) -> Unit,
    onBack: () -> Unit,
) {
    val resource = remember(page) { store.sent(page.deliveryId) }
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    ResourceScaffold(state, onBack, onRetry = { scope.launch { resource.refresh() } }, onGoHome = onBack) { sent ->
        PageScaffold(onBack, columnWidth = PAGE_WIDTH) { bars ->
            LazyColumn(Modifier.padding(bars).centeredColumn(PAGE_WIDTH), contentPadding = pagePadding()) {
                item("said", contentType = "said") {
                    Column(Modifier.padding(bottom = 32.dp), Arrangement.spacedBy(24.dp)) {
                        PageTitleRow(sent.audience?.let { audienceName(it) } ?: stringResource(R.string.school_writing_message))
                        Said(sent)
                        Counts(sent)
                    }
                }
                families(sent, onTalk)
            }
        }
    }
}

@Composable
private fun Said(sent: SeeSentMessageOutput) {
    val locale = currentLocale()
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Surface(Modifier.fillMaxWidth(), RoundedCornerShape(ZoonkRadius.xl), MaterialTheme.colorScheme.surfaceContainerHigh) {
            Text(sent.words, Modifier.padding(20.dp), style = MaterialTheme.typography.bodyLarge)
        }
        if (sent.languages.size > 1) {
            val names = formatList(sent.languages.map { languageName(it, locale) }, locale)
            Fact(ZoonkR.drawable.ic_translate, MaterialTheme.colorScheme.onSurfaceVariant, names)
        }
    }
}

private val SeeSentMessageOutputFamiliesInner.isLost get() = state == DeliveryState.UNREACHED || state == DeliveryState.STOPPED

/** Each answer and how many gave it, or how many read what asks for nothing. */
@Composable
private fun Counts(sent: SeeSentMessageOutput) {
    val families = sent.families
    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        sent.choices.forEach { choice -> AnswerCount(choice.label, families.count { it.answer?.choice == choice.key }, families.size) }
        when (sent.kind) {
            "file" -> {
                AnswerCount(
                    stringResource(R.string.school_writing_sent_file),
                    families.count { it.answer?.choice == "file" },
                    families.size,
                )
            }

            "tells" -> {
                AnswerCount(stringResource(R.string.school_messages_read), families.count { !it.isLost && it.isOpened }, families.size)
            }
        }
    }
}

@Composable
private fun AnswerCount(
    label: String,
    count: Int,
    of: Int,
) {
    Column(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(label, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
            Text(count.toString(), style = MaterialTheme.zoonkType.data)
        }
        Meter(count.toFloat() / of.coerceAtLeast(1), color = MaterialTheme.colorScheme.onSurface)
    }
}

/** Whom it didn't get to comes first: somebody has to tell them another way. */
private fun LazyListScope.families(
    sent: SeeSentMessageOutput,
    onTalk: (deliveryId: String) -> Unit,
) {
    val (lost, reached) = sent.families.partition { it.isLost }
    val missed = lost.map { it.children to it.name } + sent.withoutAdult.map { listOf(it) to null }
    if (missed.isNotEmpty()) {
        item("lost", contentType = "header") {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                MarkIcon(ZoonkR.drawable.ic_warning, size = 18.dp, tint = MaterialTheme.zoonk.warning)
                SectionHeader(stringResource(R.string.school_writing_another_way, missed.size))
            }
        }
        itemsIndexed(missed, contentType = { _, _ -> "lost" }) { index, (children, adult) ->
            Column(Modifier.bleed(16.dp)) {
                if (index > 0) ListDivider()
                ListRow(
                    headline = { Text(formatList(children, currentLocale())) },
                    supporting = { Text(adult ?: stringResource(R.string.school_writing_no_adult)) },
                )
            }
        }
    }
    item("families", contentType = "header") {
        SectionHeader(stringResource(R.string.school_writing_families), Modifier.padding(top = if (missed.isEmpty()) 0.dp else 28.dp))
    }
    itemsIndexed(reached, key = { _, family -> family.deliveryId }, contentType = { _, _ -> "family" }) { index, family ->
        Column(Modifier.bleed(16.dp)) {
            if (index > 0) ListDivider()
            Family(family, sent.choices, onOpen = if (family.hasWritten) ({ onTalk(family.deliveryId) }) else null)
        }
    }
}

@Composable
private fun Family(
    family: SeeSentMessageOutputFamiliesInner,
    choices: List<AnswerChoice>,
    onOpen: (() -> Unit)?,
) {
    val picked = choices.firstOrNull { it.key == family.answer?.choice }?.label
    val read = stringResource(R.string.school_messages_read)
    ListRow(
        headline = { Text(formatList(family.children, currentLocale())) },
        onClick = onOpen,
        leading = { Face(family.initials) },
        leadingIsGlyph = false,
        supporting = { Text(family.name) },
        meta =
            when {
                family.answer?.hasFile == true -> ({ Text(stringResource(R.string.school_writing_sent_file)) })
                picked != null -> ({ Text(picked) })
                family.isOpened -> ({ DoneMark(Modifier.semantics { contentDescription = read }) })
                else -> null
            },
    )
}
