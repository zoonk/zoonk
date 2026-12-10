package com.zoonk.android.feature.mindmaps

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.feature.onboarding.start.AttachControls
import com.zoonk.android.feature.onboarding.start.AttachedChips
import com.zoonk.android.feature.onboarding.start.MaterialButton
import com.zoonk.android.feature.onboarding.start.UnreadableNote
import com.zoonk.android.feature.onboarding.start.followedReads
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.GoalBox
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.api.models.OwnMindMap
import com.zoonk.api.models.Source
import java.util.UUID

/** What the Mind maps page needs to show the learner's own maps: the list, and the box that makes one. */
internal class YoursTab(
    val maps: List<OwnMindMap>,
    val open: (UUID) -> Unit,
    /** The box, as the tab's empty state and in New map's sheet. */
    val maker: @Composable (Modifier) -> Unit,
    val newMap: () -> Unit = {},
)

/** The Yours tab: the learner's maps, newest first, each opening at its own address; none yet is the maker's box. */
internal fun LazyListScope.yoursTab(yours: YoursTab) {
    if (yours.maps.isEmpty()) {
        item(key = "yours-maker", contentType = "maker") { yours.maker(Modifier.padding(top = 24.dp)) }
        return
    }
    itemsIndexed(yours.maps, key = { _, map -> "yours-${map.id}" }, contentType = { _, _ -> "own-map" }) { index, map ->
        Divided(index > 0) { OwnMindMapRow(map) { yours.open(map.id) } }
    }
}

/** A map of the learner's: its thumbnail (with a lock when it's private), its title, and a spinner while it's on its way. */
@Composable
internal fun OwnMindMapRow(
    map: OwnMindMap,
    onClick: () -> Unit,
) {
    val title = map.title ?: map.words ?: stringResource(R.string.mindmaps_your_map)
    ListRow(
        headline = { Text(title) },
        onClick = onClick,
        leading = { OwnMapMark(map) },
        supporting =
            when {
                map.onItsWay -> {
                    { Text(stringResource(R.string.mindmaps_being_drawn)) }
                }

                map.status == OwnMindMap.Status.FAILED -> {
                    { Text(stringResource(R.string.mindmaps_own_failed_short)) }
                }

                else -> {
                    null
                }
            },
    )
}

/** The map's mark, and on a private map a lock on its corner: only the learner opens it, unless they share its link. */
@Composable
internal fun OwnMapMark(map: OwnMindMap) {
    val shown = if (map.onItsWay) MindMapShown.Drawing else MindMapShown.Ready
    Box {
        MapMark(map.image?.thumbnailUrl, shown)
        if (map.visibility == OwnMindMap.Visibility.PRIVATE) {
            Surface(
                Modifier.align(Alignment.BottomEnd).offset(x = 4.dp, y = 4.dp),
                shape = CircleShape,
                color = MaterialTheme.colorScheme.surfaceContainerHighest,
                contentColor = MaterialTheme.colorScheme.onSurfaceVariant,
            ) {
                Icon(
                    painterResource(R.drawable.ic_lock),
                    contentDescription = stringResource(R.string.mindmaps_private),
                    modifier = Modifier.padding(3.dp).size(12.dp),
                )
            }
        }
    }
}

/** The maker's view model for a screen that shows its box, for the session that screen shows. */
@Composable
internal fun rememberMindMapMaker(app: AppContainer): MindMapMakerViewModel {
    val session = app.sessions.current?.localId
    return viewModel(key = "mind-map-maker-$session") {
        MindMapMakerViewModel(app.ownMindMaps, app.onboarding, createSavedStateHandle())
    }
}

/**
 * The maker's box: "A mind map of" and Make my map, the paperclip that adds a file, a photo, text or a link, and what
 * the last ask said when it made no map. The map it asks for opens at its address once the API answers.
 */
@Composable
internal fun MindMapMaker(
    maker: MindMapMakerViewModel,
    sources: KeyedResources<String, Source>,
    navigate: (AppRoute) -> Unit,
    modifier: Modifier = Modifier,
    onMade: () -> Unit = {},
) {
    val language = currentLocale().language
    VisitOf(maker.visit)
    ActOn(maker.made) {
        onMade()
        navigate(AppRoute.OwnMindMap(it.id.toString()))
    }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        GoalBox(
            state = maker.words,
            onSubmit = { maker.make(language) },
            canSubmitEmpty = maker.attached.isNotEmpty(),
            isSubmitting = maker.isAsking || maker.held != null,
            leading = { MaterialButton(onClick = maker::toggleAttach, enabled = !maker.materialFull) },
            placeholder = stringResource(R.string.mindmaps_maker_placeholder),
            label = stringResource(R.string.mindmaps_maker_label),
            submitLabel = stringResource(R.string.mindmaps_make),
        )

        maker.held?.let { held ->
            // Sent once the material on its way is added, so the map is made from it too.
            if (!maker.isAttaching) LaunchedEffect(held) { maker.make(language) }
        }

        val shown = followedReads(sources, maker.attached)
        if (shown.isNotEmpty()) AttachedChips(shown, maker.gone, limitReached = null, onRemove = maker::remove)
        UnreadableNote(shown, maker.gone)
        if (maker.isAttachOpen) {
            AttachControls(
                pending = maker.isAttaching,
                failure = maker.attachFailure,
                onFile = { maker.attachFile(it, language) },
                onText = { maker.attachText(it, language) },
                onLink = { maker.attachLink(it, language) },
                onCreateAccount = { navigate(AppRoute.Login) },
                onSubscribe = { navigate(AppRoute.Subscription) },
            )
        }

        Box(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) { MakerRefusal(maker.refusal, navigate) }
    }
}

/** Why the last ask made no map: a limit as the app words it, or a line; material that's gone is marked on its chip. */
@Composable
private fun MakerRefusal(
    refusal: MindMapAsked?,
    navigate: (AppRoute) -> Unit,
) {
    when (refusal) {
        is MindMapAsked.Refused -> {
            if (refusal.bound != null) {
                MindMapLine(stringResource(R.string.mindmaps_guest_bound), error = true)
            }
            MindMapLimit(refusal.limit, refusal.subject, navigate)
        }

        MindMapAsked.Unreachable -> {
            MindMapLine(stringResource(R.string.mindmaps_unreachable), error = true)
        }

        is MindMapAsked.MaterialGone, is MindMapAsked.Made, null -> {}
    }
}

/** What a refusal ran out of, as the limits word it: the reading of typed words is the day's AI help. */
private val MindMapAsked.Refused.subject: LimitSubject
    get() =
        when (resource) {
            "assist", "aiSpend" -> LimitSubject.Help
            "upload" -> LimitSubject.Uploads
            else -> LimitSubject.MindMaps
        }

@Composable
internal fun MindMapLine(
    text: String,
    modifier: Modifier = Modifier,
    error: Boolean = false,
) {
    Text(
        text,
        modifier,
        color = if (error) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}

/** New map: the maker's box over the page, which closes as the map it asked for opens. */
@Composable
internal fun NewMapSheet(
    onDismiss: () -> Unit,
    maker: @Composable (Modifier) -> Unit,
) {
    TitledSheet(title = stringResource(R.string.mindmaps_new_map), onDismiss = onDismiss) { maker(Modifier) }
}
