package com.zoonk.schools.family

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AnnounceAbsenceOutput
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SchoolPage
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import java.util.UUID

/** A family's page about one child. */
@Serializable
data class ChildPage(
    val childId: String,
) : SchoolPage

@Serializable
data class ReportPage(
    val childId: String,
) : SchoolPage

/** The report card as the school prints it. */
@Serializable
data class ReportCardPage(
    val childId: String,
    val title: String,
) : SchoolPage {
    override val isTask get() = true
}

@Serializable
data class DetailsPage(
    val childId: String,
) : SchoolPage

/** [onOpenTalk] opens a talk by one of its messages. */
fun EntryProviderScope<NavKey>.familyEntries(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
    onOpenTalk: (deliveryId: String) -> Unit,
) {
    val back: () -> Unit = { navigator.back() }
    entry<ChildPage> { page ->
        WithChild(app, page.childId, back) { child ->
            val id = UUID.fromString(child.id)
            ChildScreen(
                app.family,
                child,
                viewModel { ChildViewModel(app.family, id, createSavedStateHandle()) },
                app.sound,
                photoUrl = { workId, name -> app.workFileUrl(workId.toString(), name) },
                onBack = back,
                onOpenReport = { navigator.open(ReportPage(child.id)) },
                onOpenFamily = { navigator.open(DetailsPage(child.id)) },
                onOpenTalk = { onOpenTalk(it.toString()) },
                onSaidAway = {
                    val isKnown = it == AnnounceAbsenceOutput.Next.KNOWN
                    app.snackbars.show(if (isKnown) R.string.school_family_away_known else R.string.school_messages_sent)
                },
            )
        }
    }
    entry<ReportPage> { page ->
        WithChild(app, page.childId, back) { child ->
            ReportScreen(
                app.family,
                UUID.fromString(child.id),
                child.name,
                app.sound,
                onOpenPaper = { navigator.open(ReportCardPage(child.id, it)) },
                onBack = back,
            )
        }
    }
    entry<ReportCardPage> { page ->
        WithChild(app, page.childId, back) { child ->
            ReportCardScreen(app, UUID.fromString(child.id), child.name, page.title, back)
        }
    }
    entry<DetailsPage> { page ->
        WithChild(app, page.childId, back) { child ->
            val id = UUID.fromString(child.id)
            DetailsScreen(app.family, id, child.name, viewModel { DetailsViewModel(app.family, id, createSavedStateHandle()) }, back)
        }
    }
}

/** The child as Today knows them, so a page a tap leads to is drawn at once. One who isn't theirs anymore isn't there. */
@Composable
private fun WithChild(
    app: SchoolsContainer,
    childId: String,
    onBack: () -> Unit,
    content: @Composable (ListChildrenOutputInner) -> Unit,
) {
    val state by app.today.family.collectShown()
    val scope = rememberCoroutineScope()
    val found =
        when (val shown = state) {
            is LoadState.Loaded -> {
                shown.value.children
                    .firstOrNull { it.id == childId }
                    ?.let { LoadState.Loaded(it) } ?: LoadState.Empty
            }

            is LoadState.Failed -> {
                shown
            }

            LoadState.Empty -> {
                LoadState.Empty
            }

            LoadState.Idle, LoadState.Loading -> {
                LoadState.Loading
            }
        }
    ResourceScaffold(found, onBack, onRetry = { scope.launch { app.today.family.refresh() } }, onGoHome = onBack, content = content)
}
