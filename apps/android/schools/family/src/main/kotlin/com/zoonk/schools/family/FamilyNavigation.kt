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
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SchoolPage
import com.zoonk.schools.ui.LocalPeopleHere
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import java.util.UUID

/** A family's page about one child. */
@Serializable
data class ChildPage(
    val childId: String,
    val away: Boolean = false,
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
            ChildScreen(
                child,
                schoolOf(child),
                back,
            ) { AboutChild(app, child, asked = emptySet(), navigator, onOpenTalk, away = page.away) }
        }
    }
    entry<ReportPage> { page ->
        WithChild(app, page.childId, back) { child ->
            ReportScreen(
                app,
                UUID.fromString(child.id),
                child,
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
            DetailsScreen(
                app.family,
                child,
                schoolOf(child),
                viewModel { DetailsViewModel(app.family, id, createSavedStateHandle()) },
                back,
            )
        }
    }
}

/** All there is about one child but their name, on their own page and on the Today of a parent with no other. */
@Composable
fun AboutChild(
    app: SchoolsContainer,
    child: ListChildrenOutputInner,
    /** The questions the page asks already, over all this. */
    asked: Set<String>,
    navigator: SchoolNavigator,
    onOpenTalk: (deliveryId: String) -> Unit,
    isOnToday: Boolean = false,
    away: Boolean = false,
) {
    val id = UUID.fromString(child.id)
    ChildParts(
        app,
        child,
        timeZone = schoolOf(child)?.timeZone ?: "UTC",
        away,
        asked,
        isOnToday,
        viewModel(key = child.id) { ChildViewModel(app.family, id, createSavedStateHandle()) },
        FromChild(
            onOpenReport = { navigator.open(ReportPage(child.id)) },
            onOpenFamily = { navigator.open(DetailsPage(child.id)) },
            onOpenTalk = onOpenTalk,
            onSaidAway = {
                val isKnown = it == AnnounceAbsenceOutput.Next.KNOWN
                app.snackbars.show(if (isKnown) R.string.school_family_away_known else R.string.school_messages_sent)
            },
        ),
    )
}

@Composable
internal fun schoolOf(child: ListChildrenOutputInner): WhoAmIOutputSchoolsInner? =
    LocalPeopleHere.current.current
        ?.who
        ?.schools
        ?.firstOrNull { it.id == child.schoolId }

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
