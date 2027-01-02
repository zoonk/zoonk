package com.zoonk.schools.writing

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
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
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.rowMarkSize
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.format.languageName
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AnswerChoice
import com.zoonk.schools.api.models.DeliveryState
import com.zoonk.schools.api.models.SeeSentMessageOutput
import com.zoonk.schools.api.models.SeeSentMessageOutputFamiliesInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.SentMessagePage
import com.zoonk.schools.ui.ClassCircle
import com.zoonk.schools.ui.Face
import com.zoonk.schools.ui.FaceCells
import com.zoonk.schools.ui.FaceResult
import com.zoonk.schools.ui.PAGE_WIDTH
import com.zoonk.schools.ui.TheirFiles
import com.zoonk.schools.ui.ThingHead
import com.zoonk.schools.ui.audienceName
import com.zoonk.schools.ui.faceSize
import com.zoonk.schools.ui.initialsOf
import kotlinx.coroutines.launch
import com.zoonk.android.R as ZoonkR

/** A message to many: what was said, what each family answered, and whom it never reached. */
@Composable
internal fun SentMessageScreen(
    page: SentMessagePage,
    app: SchoolsContainer,
    onTalk: (deliveryId: String) -> Unit,
    onBack: () -> Unit,
) {
    val resource = remember(page) { app.writing.sent(page.deliveryId) }
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    ResourceScaffold(state, onBack, onRetry = { scope.launch { resource.refresh() } }, onGoHome = onBack) { sent ->
        var selected by rememberSaveable(page) { mutableStateOf<String?>(null) }
        sent.families.firstOrNull { it.deliveryId == selected }?.let { family ->
            TitledSheet(family.name, onDismiss = { selected = null }) {
                Family(
                    app,
                    family,
                    sent.choices,
                    onOpen =
                        if (family.hasWritten) {
                            (
                                {
                                    selected = null
                                    onTalk(family.deliveryId)
                                }
                            )
                        } else {
                            null
                        },
                )
            }
        }
        val title = sent.audience?.let { audienceName(it) } ?: stringResource(R.string.school_writing_message)
        PageScaffold(onBack, title = { Text(title) }, columnWidth = PAGE_WIDTH) { bars ->
            LazyVerticalGrid(
                FaceCells(glyphScale()),
                Modifier.padding(bars).centeredColumn(PAGE_WIDTH),
                contentPadding = pagePadding(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                item("said", span = { GridItemSpan(maxLineSpan) }, contentType = "said") {
                    Column(Modifier.padding(bottom = 32.dp), Arrangement.spacedBy(24.dp)) {
                        ThingHead(
                            title,
                            art = sent.audience?.className?.let { name -> { size -> ClassCircle(name, size = size, isNamed = true) } },
                        )
                        Said(sent)
                        Counts(sent)
                    }
                }
                families(sent) { selected = it }
            }
        }
    }
}

@Composable
private fun Said(sent: SeeSentMessageOutput) {
    val locale = currentLocale()
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(sent.words, style = MaterialTheme.typography.titleLarge)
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
    val families = sent.families.filterNot { it.isLost }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(32.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        for (choice in sent.choices) {
            AnswerCount(choice.label, families.count { it.answer?.choice == choice.key })
        }
        val asks = sent.choices.isNotEmpty() || sent.kind == "file"
        if (sent.kind ==
            "file"
        ) {
            AnswerCount(stringResource(R.string.school_writing_sent_file), families.count { it.answer?.choice == "file" })
        }
        if (!asks) AnswerCount(stringResource(R.string.school_messages_read), families.count { it.isOpened })
        val waiting = families.count { if (asks) it.answer == null else !it.isOpened }
        AnswerCount(stringResource(R.string.school_writing_not_yet), waiting)
    }
}

@Composable
private fun AnswerCount(
    label: String,
    count: Int,
) {
    Column(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(4.dp)) {
        Text(count.toString(), style = MaterialTheme.typography.headlineLarge)
        Text(label, style = MaterialTheme.typography.bodyMedium)
    }
}

/** Whom it didn't get to comes first: somebody has to tell them another way. */
private fun LazyGridScope.families(
    sent: SeeSentMessageOutput,
    onPick: (String) -> Unit,
) {
    val (lost, reached) = sent.families.partition { it.isLost }
    val missed = lost.map { it.children to it.name } + sent.withoutAdult.map { listOf(it) to null }
    if (missed.isNotEmpty()) {
        item("lost", span = { GridItemSpan(maxLineSpan) }, contentType = "header") {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                MarkIcon(ZoonkR.drawable.ic_warning, size = 18.dp, tint = MaterialTheme.zoonk.warning)
                SectionHeader(stringResource(R.string.school_writing_another_way, missed.size))
            }
        }
        itemsIndexed(missed, span = { _, _ -> GridItemSpan(maxLineSpan) }, contentType = { _, _ -> "lost" }) { index, (children, adult) ->
            Column(Modifier.bleed(16.dp)) {
                if (index > 0) ListDivider()
                ListRow(
                    headline = { Text(formatList(children, currentLocale())) },
                    supporting = { Text(adult ?: stringResource(R.string.school_writing_no_adult)) },
                )
            }
        }
    }
    items(
        reached.sortedWith(compareBy({ it.answer != null }, { it.isOpened })),
        key = { it.deliveryId },
        contentType = { "face" },
    ) { family ->
        val choice = sent.choices.firstOrNull { it.key == family.answer?.choice }?.label
        val done = family.isOpened || family.answer != null
        val name = formatList(family.children, currentLocale()).ifBlank { family.name }
        val student = family.students.firstOrNull()
        val line =
            when {
                !family.answer?.papers.isNullOrEmpty() -> stringResource(R.string.school_writing_sent_file)
                choice != null -> choice
                family.hasWritten -> stringResource(R.string.school_writing_replied)
                else -> null
            }
        val read = if (family.isOpened) stringResource(R.string.school_messages_read) else null
        FaceResult(
            personId = student?.id ?: family.deliveryId,
            initials = student?.let { initialsOf(it.name) } ?: family.initials,
            name = name,
            description = listOfNotNull(name, family.name, line, read).distinct().joinToString(),
            line = line,
            share = if (done) 1f else null,
        ) { onPick(family.deliveryId) }
    }
}

@Composable
private fun Family(
    app: SchoolsContainer,
    family: SeeSentMessageOutputFamiliesInner,
    choices: List<AnswerChoice>,
    onOpen: (() -> Unit)?,
) {
    val picked = choices.firstOrNull { it.key == family.answer?.choice }?.label
    val read = stringResource(R.string.school_messages_read)
    val papers = family.answer?.papers.orEmpty()
    // A row's footer starts after a symbol, and a face is wider.
    val wordsStart = faceSize() - rowMarkSize()
    ListRow(
        headline = { Text(formatList(family.children, currentLocale())) },
        onClick = onOpen,
        leading = { Face(family.initials) },
        supporting = { Text(family.name) },
        footer = if (papers.isEmpty()) null else ({ TheirFiles(app, family.deliveryId, papers, Modifier.padding(start = wordsStart)) }),
        meta =
            when {
                papers.isNotEmpty() -> null
                picked != null -> ({ Text(picked) })
                family.isOpened -> ({ DoneMark(Modifier.semantics { contentDescription = read }) })
                else -> null
            },
    )
}
