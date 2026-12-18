package com.zoonk.android.feature.mindmaps

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.feature.missions.doneRoutes
import com.zoonk.android.feature.onboarding.MAX_GOAL_LENGTH
import com.zoonk.android.feature.onboarding.start.AttachButton
import com.zoonk.android.feature.onboarding.start.ComposerAnnouncements
import com.zoonk.android.feature.onboarding.start.ComposerNotes
import com.zoonk.android.feature.onboarding.start.HeldTextSheet
import com.zoonk.android.feature.onboarding.start.MaterialChips
import com.zoonk.android.feature.onboarding.start.UnreadableNote
import com.zoonk.android.feature.onboarding.start.canUpload
import com.zoonk.android.feature.onboarding.start.followedChips
import com.zoonk.android.feature.onboarding.start.picked
import com.zoonk.android.feature.onboarding.start.shownUploads
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.GoalBox
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.LinkText
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.statusLink
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.theme.balanced
import com.zoonk.api.models.AllowanceResponse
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

/** A map's title wherever it shows: its own, its outline's, the learner's words, or "Your mind map". */
@Composable
internal fun ownMapTitle(map: OwnMindMap): String =
    map.title ?: map.outline?.title ?: map.words ?: stringResource(R.string.mindmaps_your_map)

/** A map of the learner's: its picture or a quiet square, its title, and under it what [ownMapState] says. */
@Composable
internal fun OwnMindMapRow(
    map: OwnMindMap,
    onClick: () -> Unit,
) {
    val state = ownMapState(map)
    ListRow(
        headline = { Text(ownMapTitle(map)) },
        onClick = onClick,
        leading = { OwnMapMark(map) },
        supporting = state?.let { { Text(it) } },
    )
}

/** What a row says under its title: that the map is on its way, or who can open it when only the learner can. */
@Composable
internal fun ownMapState(map: OwnMindMap): String? =
    when {
        map.onItsWay -> stringResource(R.string.mindmaps_own_being_made)
        map.visibility != OwnMindMap.Visibility.PRIVATE -> null
        map.shareCode != null -> stringResource(R.string.mindmaps_shared_by_link)
        else -> stringResource(R.string.mindmaps_only_you)
    }

/** The map's picture, or until it has one a filled square. */
@Composable
internal fun OwnMapMark(map: OwnMindMap) {
    val thumbnail = map.image?.thumbnailUrl
    if (thumbnail != null) MapMark(thumbnail, MindMapShown.Ready) else FilledMapMark()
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
 * The maker's box, on the goal box's composer: "A mind map of" and Make my map, the paperclip that adds a file or a
 * photo (taken now or from the library), a paste or a picture dropped in, and what the last ask said when it made no
 * map. A guest adds material too; what's past their bounds stays as a chip that says so. The map it asks for opens at
 * its address once the API answers.
 */
@Composable
internal fun MindMapMaker(
    maker: MindMapMakerViewModel,
    sources: KeyedResources<String, Source>,
    navigate: (AppRoute) -> Unit,
    modifier: Modifier = Modifier,
    guest: Boolean = false,
    allowance: AllowanceResponse? = null,
    onMade: () -> Unit = {},
) {
    val language = currentLocale().language
    val composer = maker.composer
    val resolver = LocalContext.current.contentResolver
    val uploads = composer.shownUploads(allowance)
    // At the upload limit the paperclip leaves the box: the limit shows under it, untapped.
    val canUpload = composer.canUpload(uploads)
    var openText by rememberSaveable { mutableStateOf<String?>(null) }
    val toAccount = { navigate(AppRoute.Login) }
    VisitOf(maker.visit)
    ActOn(maker.made) {
        onMade()
        navigate(AppRoute.OwnMindMap(it.id.toString()))
        it.missions.doneRoutes().forEach(navigate)
    }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        val shown = followedChips(sources, composer.chips, maker.gone)
        GoalBox(
            state = maker.words,
            onSubmit = { maker.make(language) },
            canSubmitEmpty = composer.hasSendable,
            isSubmitting = maker.isAsking || maker.held != null,
            leading =
                if (canUpload) {
                    {
                        AttachButton(
                            onFile = { file, preview -> maker.addFile(file, language, preview, guest) },
                            enabled = !composer.isFull,
                        )
                    }
                } else {
                    null
                },
            attachments =
                if (shown.isNotEmpty()) {
                    {
                        Box {
                            MaterialChips(shown, onRemove = maker::remove, onOpen = { openText = it })
                            ComposerAnnouncements(composer)
                        }
                    }
                } else {
                    null
                },
            onPasteMaterial = { maker.paste(it, canUpload, language) },
            onReceiveFiles = { uris ->
                maker.receivePictures(uris.map { resolver.picked(it) to it.toString() }, canUpload, language, guest)
            },
            placeholder = stringResource(R.string.mindmaps_maker_placeholder),
            label = stringResource(R.string.mindmaps_maker_label),
            submitLabel = stringResource(R.string.mindmaps_make),
        )

        maker.held?.let { held ->
            // Sent once the material on its way is added, so the map is made from it too.
            if (!composer.isAdding) LaunchedEffect(held) { maker.sendHeld(language) }
        }

        ComposerNotes(
            composer,
            uploads,
            canAttach = true,
            signUpAsked = false,
            toAccount,
            onSubscribe = { navigate(AppRoute.Subscription) },
        )
        UnreadableNote(shown)
        Box(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) { MakerRefusal(maker.refusal, navigate) }
    }

    val open = openText?.let { key -> composer.chips.find { it.key == key && it.text != null } }
    if (openText != null && open == null) LaunchedEffect(openText) { openText = null }
    open?.let { chip ->
        val text = requireNotNull(chip.text)
        val current = maker.words.text.trimEnd()
        val fits = (if (current.isBlank()) 0 else current.length + 1) + text.length <= MAX_GOAL_LENGTH
        HeldTextSheet(
            text = text,
            canPutBack = fits && !maker.isAsking && maker.held == null,
            onPutBack = {
                openText = null
                maker.putBack(chip.key)
            },
            onRemove = {
                openText = null
                maker.remove(chip.key)
            },
            onDismiss = { openText = null },
        )
    }
}

/**
 * Main's `MapRetry`: a failed map's Try again sends the learner's own request again, its files included, which the box
 * can't hold. A file that's gone from their library leaves the [box], its words in it, to add the file again.
 */
@Composable
internal fun MapRetry(
    maker: MindMapMakerViewModel,
    map: OwnMindMap,
    navigate: (AppRoute) -> Unit,
    box: @Composable (Modifier) -> Unit,
) {
    if (maker.materialMissing(map.id)) {
        MindMapLine(stringResource(R.string.mindmaps_material_missing), Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        box(Modifier)
        return
    }

    VisitOf(maker.visit)
    ActOn(maker.made) {
        navigate(AppRoute.OwnMindMap(it.id.toString()))
        it.missions.doneRoutes().forEach(navigate)
    }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Button(onClick = { maker.retry(map.id, map.words) }, busy = maker.isAsking) {
            Text(stringResource(R.string.mindmaps_try_again))
        }
        Box(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) { MakerRefusal(maker.refusal, navigate) }
    }
}

/**
 * Why the last ask made no map, as web says it: an account for a guest, no more maps for now with the way to more, or a
 * line to try again; material that's gone is marked on its chip.
 */
@Composable
private fun MakerRefusal(
    refusal: MindMapAsked?,
    navigate: (AppRoute) -> Unit,
) {
    when (refusal) {
        is MindMapAsked.Refused -> {
            when (val limit = refusal.limit) {
                Limit.SignUpRequired -> {
                    AccountLine(stringResource(R.string.mindmaps_to_make_more), onCreateAccount = { navigate(AppRoute.Login) })
                }

                is Limit.Reached, is Limit.SlowDown -> {
                    val subscribe = limit !is Limit.Reached || (limit.tier != LimitTier.Plus && limit.liftedByPlus)
                    WordsThenLink(
                        stringResource(R.string.mindmaps_no_more_for_now),
                        stringResource(R.string.mindmaps_subscribe).takeIf { subscribe },
                        onClick = { navigate(AppRoute.Subscription) },
                    )
                }
            }
        }

        MindMapAsked.Unreachable -> {
            MindMapLine(stringResource(R.string.mindmaps_start_failed), error = true)
        }

        is MindMapAsked.MaterialGone, is MindMapAsked.Made, null -> {}
    }
}

/** "Create a free account" as a link, then [words] after it: "to keep it.", "to make more maps." */
@Composable
internal fun AccountLine(
    words: String,
    onCreateAccount: () -> Unit,
) {
    LinkThenWords(stringResource(R.string.mindmaps_create_account), words, onCreateAccount)
}

/**
 * A link, then the [words] that finish its sentence, as web writes "Create a free account to keep it.": its lines
 * balanced, so a wrapped one never leaves a word alone.
 */
@Composable
internal fun LinkThenWords(
    link: String,
    words: String,
    onClick: () -> Unit,
) {
    LinkText(
        buildAnnotatedString {
            withStyle(SpanStyle(color = MaterialTheme.colorScheme.onSurface)) { append(statusLink(link, onClick)) }
            append(" ")
            append(words)
        },
        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium.balanced(),
    )
}

/** [words], then a link after them when there's one: "No more new mind maps for now. Subscribe". */
@Composable
private fun WordsThenLink(
    words: String,
    link: String?,
    onClick: () -> Unit,
) {
    LinkText(
        buildAnnotatedString {
            append(words)
            if (link != null) {
                append(" ")
                withStyle(SpanStyle(color = MaterialTheme.colorScheme.onSurface)) { append(statusLink(link, onClick)) }
            }
        },
        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium.balanced(),
    )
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
