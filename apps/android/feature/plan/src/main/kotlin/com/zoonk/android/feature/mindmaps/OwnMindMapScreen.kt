package com.zoonk.android.feature.mindmaps

import android.content.ClipData
import android.content.Intent
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.start.GoalErrorAlert
import com.zoonk.android.feature.onboarding.start.GoalSenderViewModel
import com.zoonk.android.feature.onboarding.start.SentGoalOpens
import com.zoonk.android.feature.player.LessonTitle
import com.zoonk.android.feature.subscription.CreateAccountGate
import com.zoonk.android.feature.subscription.SubscribeGate
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.TaskNotFound
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.GoalBox
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.MeterPart
import com.zoonk.android.ui.components.MeterParts
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageHeader
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.DETAIL_PAGE_WIDTH
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.api.models.MindMapImage
import com.zoonk.api.models.NearMindMap
import com.zoonk.api.models.OwnMindMap
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Locale
import java.util.UUID
import kotlin.time.Duration.Companion.seconds

/**
 * One of the learner's maps at its own address: the wait while it's read and drawn, then the map, in one place. The
 * outline shows as soon as it's written and the picture only once it passed its check, in a square held from the first
 * frame; a map that wasn't drawn offers the closest ones.
 */
@Composable
fun OwnMindMapScreen(
    route: AppRoute.OwnMindMap,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val host = mindMapsHost(app)
    val id = remember(route.mindMapId) { runCatching { UUID.fromString(route.mindMapId) }.getOrNull() }
    if (host == null || id == null) {
        TaskNotFound(navigator)
        return
    }
    val close: () -> Unit = { navigator.closeTask() }
    val resource = app.ownMindMaps.map[id]
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    val files = LocalContext.current.applicationContext.contentResolver
    val vm =
        viewModel(key = "own-mind-map-$id-${host.session.localId}") {
            OwnMindMapViewModel(app.ownMindMaps, app.mindMaps, host.session, id, { app.sessions.current }, files::openOutputStream)
        }
    val maker = rememberMindMapMaker(app)
    val allowance by app.subscriptions.allowance.collectShown()
    val sender = viewModel(key = "own-mind-map-goal-$id") { GoalSenderViewModel(app.onboarding, app.analytics) }
    val goalWords = rememberTextFieldState()
    val context = LocalContext.current
    val language = currentLocale().language
    val guest = host.tier() == LimitTier.Guest

    VisitOf(vm.visit)
    SentGoalOpens(sender, goalWords, navigator)
    ActOn(vm.outcome) { outcome ->
        when (outcome) {
            is OwnMapOutcome.Shared -> {
                outcome.slug?.let { context.shareLink(AppLink.webUrl("/map/$it", language)) }
            }

            OwnMapOutcome.StoppedSharing -> {
                app.snackbars.show(R.string.mindmaps_link_stopped)
            }

            OwnMapOutcome.Deleted -> {
                close()
            }

            is OwnMapOutcome.Failed -> {
                app.snackbars.show(
                    when (outcome.write) {
                        OwnMapWrite.Share -> R.string.mindmaps_share_failed
                        OwnMapWrite.StopSharing -> R.string.mindmaps_stop_sharing_failed
                        OwnMapWrite.Delete -> R.string.mindmaps_delete_failed
                    },
                )
            }
        }
    }
    ActOn(vm.pictureSaved) { app.snackbars.show(if (it == PictureSave.Saved) R.string.mindmaps_saved else R.string.mindmaps_save_failed) }

    when (val shown = state) {
        is LoadState.Loaded -> {
            val map = shown.value
            FollowWhileDrawn(resource, map.onItsWay)
            CompositionLocalProvider(LocalPrivatePictures provides host.pictures) {
                OwnMindMapPage(
                    map = map,
                    state = OwnMapState(isGuest = guest, busy = vm.busy, sharing = vm.isSharing),
                    actions =
                        OwnMapActions(
                            close = close,
                            navigate = navigator::open,
                            share = { vm.share(map.visibility == OwnMindMap.Visibility.PUBLIC, map.shareCode) },
                            closeShare = vm::closeShare,
                            stopSharing = vm::stopSharing,
                            delete = vm::delete,
                            savePicture = vm::savePicture,
                            copied = {
                                if (Build.VERSION.SDK_INT <
                                    Build.VERSION_CODES.TIRAMISU
                                ) {
                                    app.snackbars.show(R.string.mindmaps_link_copied)
                                }
                            },
                        ),
                    maker = { modifier -> MindMapMaker(maker, app.onboarding.sources, navigator::open, modifier, guest, allowance.value) },
                    retry = {
                        MapRetry(
                            maker,
                            map,
                            navigator::open,
                        ) { modifier -> MindMapMaker(maker, app.onboarding.sources, navigator::open, modifier, guest, allowance.value) }
                    },
                    understand = { title ->
                        UnderstandBox(title, goalWords, sender, navigator)
                    },
                )
            }
        }

        is LoadState.Failed -> {
            if (shown.error == ApiError.NotFound) {
                TaskNotFound(navigator)
            } else {
                TaskScaffold(onClose = close) { LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } }, Modifier.padding(it)) }
            }
        }

        LoadState.Empty -> {
            TaskNotFound(navigator)
        }

        LoadState.Idle, LoadState.Loading -> {
            TaskScaffold(onClose = close) { PageLoading(Modifier.padding(it), MaterialTheme.colorScheme.tertiary) }
        }
    }
}

/** The API's pace for a map on its way: read it again every 3 seconds while the screen is started. */
@Composable
private fun FollowWhileDrawn(
    resource: Resource<OwnMindMap>,
    onItsWay: Boolean,
) {
    if (!onItsWay) return
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(resource, lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                delay(3.seconds)
                resource.refresh()
            }
        }
    }
}

/**
 * The goal box under a finished map, its words already "understand" the map's title, or "learn about" it quoted whole
 * when it's a question, which can't follow a verb: sending it starts a plan on the map's topic, as Start would.
 */
@Composable
private fun UnderstandBox(
    title: String,
    words: TextFieldState,
    sender: GoalSenderViewModel,
    navigator: AppNavigator,
) {
    val locale = currentLocale()
    val understand = understandWords(title)
    LaunchedEffect(understand) { if (words.text.isEmpty()) words.edit { replace(0, length, understand) } }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        GoalBox(state = words, onSubmit = { sender.send(it, locale.language) }, isSubmitting = sender.isSending, placeholder = title)
        GoalErrorAlert(
            sender.error,
            onCreateAccount = { navigator.open(AppRoute.Login) },
            onOpenPlan = { navigator.open(AppRoute.Plan()) },
            onSubscribe = { navigator.open(AppRoute.Subscription) },
        )
    }
}

/** The goal box's words under a finished map: "understand" its title, or "learn about" it quoted whole when it's a question. */
@Composable
internal fun understandWords(title: String): String =
    if (isQuestion(title)) {
        stringResource(R.string.mindmaps_learn_about_question, title)
    } else {
        stringResource(R.string.mindmaps_understand_title, inSentence(title, currentLocale()))
    }

/** Main's `isQuestion`: a title asked as a question, in any script's question mark. */
internal fun isQuestion(title: String): Boolean = title.any { it == '?' || it == '？' || it == '¿' }

/**
 * A title read mid-sentence: no closing mark, and its first capital lowered unless it starts a name like "DNA", or in
 * German, which capitalizes every noun.
 */
internal fun inSentence(
    title: String,
    locale: Locale,
): String {
    val words = title.trimEnd('.', '?', '!')
    val lower = locale.language != "de" && words.length > 1 && words[0].isUpperCase() && words[1].isLowerCase()
    return if (lower) words.substring(0, 1).lowercase(locale) + words.substring(1) else words
}

internal data class OwnMapState(
    val isGuest: Boolean = false,
    val busy: Boolean = false,
    val sharing: Boolean = false,
)

internal data class OwnMapActions(
    val close: () -> Unit,
    val navigate: (AppRoute) -> Unit,
    val share: () -> Unit = {},
    val closeShare: () -> Unit = {},
    val stopSharing: () -> Unit = {},
    val delete: () -> Unit = {},
    val savePicture: (url: String, to: android.net.Uri) -> Unit = { _, _ -> },
    val copied: () -> Unit = {},
)

/** The map's page, by what became of the request: on its way and ready share one layout; the rest say why there's no map. */
@Composable
internal fun OwnMindMapPage(
    map: OwnMindMap,
    state: OwnMapState,
    actions: OwnMapActions,
    maker: @Composable (Modifier) -> Unit,
    retry: @Composable () -> Unit = {},
    understand: @Composable (title: String) -> Unit = {},
) {
    var zoomed by rememberSaveable { mutableStateOf(false) }
    var deleting by rememberSaveable { mutableStateOf(false) }
    val outline = map.outline
    val image = map.image
    val title = ownMapTitle(map)
    val save = image?.let { rememberSavePicture(actions.savePicture, it, title) }

    if (zoomed && outline != null) {
        BackHandler { zoomed = false }
        MindMapViewer(ViewedMap(title, image, outline), onClose = { zoomed = false }, onSave = save)
        return
    }

    val made = map.status == OwnMindMap.Status.READY || map.onItsWay
    val listed = map.status != OwnMindMap.Status.REFUSED && map.status != OwnMindMap.Status.NOT_DRAWN
    TaskScaffold(
        onClose = actions.close,
        // A request that made no map says why in the page, not over it.
        title = { if (made) LessonTitle(title) },
        actions = { if (listed) MapMenu(map, actions, onDelete = { deleting = true }) },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding).verticalScroll(rememberScrollState())) {
            BeforeFold { beforeFold ->
                Column(
                    beforeFold.widthIn(max = DETAIL_PAGE_WIDTH).padding(pagePadding()),
                    verticalArrangement = Arrangement.spacedBy(24.dp),
                ) {
                    when (map.status) {
                        OwnMindMap.Status.READING, OwnMindMap.Status.DRAWING, OwnMindMap.Status.READY -> {
                            MapAndWords(map, title, state, actions, save, onZoom = { zoomed = true })
                            if (map.status == OwnMindMap.Status.READY) understand(title)
                        }

                        OwnMindMap.Status.NOT_DRAWN -> {
                            NotDrawn(map, state, actions)
                        }

                        OwnMindMap.Status.REFUSED -> {
                            NoMap(R.string.mindmaps_refused_title, R.string.mindmaps_refused_line, maker)
                        }

                        OwnMindMap.Status.FAILED, OwnMindMap.Status.UNKNOWN_DEFAULT_OPEN_API -> {
                            StopHeader(R.string.mindmaps_own_failed_title, R.string.mindmaps_own_failed_line)
                            retry()
                        }
                    }
                }
            }
        }
    }

    if (state.sharing) ShareSheet(map, title, state, actions)
    if (deleting) {
        DeleteDialog(
            isPrivate = map.visibility == OwnMindMap.Visibility.PRIVATE,
            onConfirm = {
                deleting = false
                actions.delete()
            },
            onDismiss = { deleting = false },
        )
    }
}

/**
 * The meter while it's on its way, the picture's square, what to do with a finished map, and its words: while it's
 * made, where its picture failed its check, or when the learner asks for them.
 */
@Composable
private fun MapAndWords(
    map: OwnMindMap,
    title: String,
    state: OwnMapState,
    actions: OwnMapActions,
    save: (() -> Unit)?,
    onZoom: () -> Unit,
) {
    var asText by rememberSaveable { mutableStateOf(false) }
    val outline = map.outline
    val ready = map.status == OwnMindMap.Status.READY
    if (map.onItsWay) MapMeter(map.stage)
    if (map.image != null || !ready) {
        PictureSlot(map.image, mindMapAlt(outline, title), title, onZoom = onZoom.takeIf { ready && outline != null })
    }
    if (ready) {
        MapActions(
            save = save,
            share = actions.share,
            sharing = state.busy && !state.sharing,
            third =
                if (map.image != null && outline != null) {
                    { modifier -> AsTextButton(asText, onClick = { asText = !asText }, modifier) }
                } else {
                    null
                },
        )
        if (state.isGuest) AccountLine(stringResource(R.string.mindmaps_to_keep_it), onCreateAccount = { actions.navigate(AppRoute.Login) })
    }
    if (outline != null && !(ready && map.image != null && !asText)) {
        if (ready && map.image == null) MindMapLine(stringResource(R.string.mindmaps_as_text_note))
        MindMapOutlineText(outline)
    }
}

/**
 * Download, Share and a [third] (As text, or Save on a map from a link): on a phone Download takes the first row and
 * the other two share the second, as web lays them out; with room they sit in one row.
 */
@Composable
internal fun MapActions(
    save: (() -> Unit)?,
    share: () -> Unit,
    sharing: Boolean,
    third: (@Composable (Modifier) -> Unit)?,
) {
    val download: @Composable (Modifier) -> Unit = { modifier ->
        save?.let {
            OutlinedButton(onClick = it, modifier = modifier, leadingIcon = { ButtonIcon(R.drawable.ic_download) }) {
                Text(stringResource(R.string.mindmaps_download_png), maxLines = 1)
            }
        }
    }
    val rest: @Composable (Modifier) -> Unit = { modifier ->
        OutlinedButton(onClick = share, modifier = modifier, busy = sharing, leadingIcon = { ButtonIcon(R.drawable.ic_share) }) {
            Text(stringResource(R.string.mindmaps_share), maxLines = 1)
        }
        third?.invoke(modifier)
    }
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        if (maxWidth >= ACTIONS_IN_A_ROW) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                download(Modifier)
                rest(Modifier)
            }
        } else {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                download(Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { rest(Modifier.weight(1f)) }
            }
        }
    }
}

/** Read as text: the map's words in place of its picture, pressed while they show. */
@Composable
private fun AsTextButton(
    shown: Boolean,
    onClick: () -> Unit,
    modifier: Modifier,
) {
    OutlinedButton(
        onClick = onClick,
        modifier = modifier.semantics { toggleableState = ToggleableState(shown) },
        colors =
            ButtonDefaults.outlinedButtonColors(
                containerColor = if (shown) MaterialTheme.colorScheme.secondaryContainer else Color.Transparent,
                contentColor = if (shown) MaterialTheme.colorScheme.onSecondaryContainer else MaterialTheme.colorScheme.onSurface,
            ),
        leadingIcon = { ButtonIcon(R.drawable.ic_notes) },
    ) { Text(stringResource(R.string.mindmaps_read_as_text), maxLines = 1) }
}

/** Main's `MindMapSaveButton`: Save keeps a map in the learner's list, the bookmark every saved map wears; Saved takes it off. */
@Composable
internal fun MapSaveButton(
    saved: Boolean,
    onClick: () -> Unit,
    modifier: Modifier,
) {
    OutlinedButton(
        onClick = onClick,
        modifier = modifier.semantics { toggleableState = ToggleableState(saved) },
        leadingIcon = { ButtonIcon(if (saved) R.drawable.ic_bookmark_filled else R.drawable.ic_bookmark) },
    ) { Text(stringResource(if (saved) R.string.mindmaps_saved_state else R.string.mindmaps_save), maxLines = 1) }
}

/** Main's `sm`: from there web keeps the three actions in one row. */
private val ACTIONS_IN_A_ROW = 480.dp

/** Where the map stands: understanding the request, outlining its ideas, drawing its picture. */
internal enum class MapStage { Understanding, Outlining, Drawing }

internal val OwnMindMap.stage: MapStage
    get() =
        when {
            status == OwnMindMap.Status.READING -> MapStage.Understanding
            outline == null -> MapStage.Outlining
            else -> MapStage.Drawing
        }

/**
 * Main's three-part wait: each part filled once it's done and the current one pale, each named, with no time said.
 * Where a name can't fit its third (a large text size), only the current one shows, so no word breaks.
 */
@Composable
private fun MapMeter(stage: MapStage) {
    val labels = MapStage.entries.map { stringResource(STAGE_LABELS.getValue(it)) }
    val done = MaterialTheme.colorScheme.tertiary
    val style = MaterialTheme.typography.labelMedium
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    Column(
        Modifier.fillMaxWidth().clearAndSetSemantics {
            contentDescription = labels[stage.ordinal]
            liveRegion = LiveRegionMode.Polite
        },
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        MeterParts(
            MapStage.entries.map { part ->
                MeterPart(
                    when {
                        part < stage -> MeterPart.Fill.Solid(done)
                        part == stage -> MeterPart.Fill.Solid(done.copy(alpha = CURRENT_STAGE_ALPHA))
                        else -> MeterPart.Fill.Track
                    },
                )
            },
            height = 4.dp,
            gap = STAGE_GAP,
        )
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val third = (maxWidth - STAGE_GAP * 2) / 3
            val fits =
                labels.all {
                    with(density) {
                        measurer
                            .measure(it, style, softWrap = false)
                            .size.width
                            .toDp()
                    } <= third
                }
            if (fits) {
                Row(horizontalArrangement = Arrangement.spacedBy(STAGE_GAP)) {
                    MapStage.entries.forEach { part ->
                        StageLabel(labels[part.ordinal], current = part == stage, Modifier.weight(1f))
                    }
                }
            } else {
                StageLabel(labels[stage.ordinal], current = true)
            }
        }
    }
}

@Composable
private fun StageLabel(
    label: String,
    current: Boolean,
    modifier: Modifier = Modifier,
) {
    Text(
        label,
        modifier,
        color = if (current) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.labelMedium,
        softWrap = false,
    )
}

private val STAGE_LABELS =
    mapOf(
        MapStage.Understanding to R.string.mindmaps_stage_understanding,
        MapStage.Outlining to R.string.mindmaps_stage_outlining,
        MapStage.Drawing to R.string.mindmaps_stage_drawing,
    )

/** Main's `bg-success/35` for the part under way. */
private const val CURRENT_STAGE_ALPHA = 0.35f
private val STAGE_GAP = 3.dp

/**
 * The picture's square, held from the first frame; filled and quiet until the picture passed its check. Once it opens
 * full size, a mark in its corner says so: on a phone its small print is too small to read in place, as main's says.
 */
@Composable
internal fun PictureSlot(
    image: MindMapImage?,
    alt: String,
    title: String,
    onZoom: (() -> Unit)?,
) {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val zoomLabel = stringResource(R.string.mindmaps_open_named, title)
    Box(
        Modifier
            .fillMaxWidth()
            .aspectRatio(1f)
            .clip(shape)
            .background(MaterialTheme.colorScheme.surfaceContainerHigh)
            .then(if (image != null) Modifier.border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape) else Modifier)
            .then(if (onZoom != null) Modifier.clickable(onClickLabel = zoomLabel, onClick = onZoom) else Modifier),
    ) {
        if (image != null) {
            MapPicture(
                url = image.url,
                contentDescription = alt,
                modifier = Modifier.fillMaxSize(),
                contentScale = ContentScale.Fit,
                thumbnailUrl = image.thumbnailUrl,
            )
            if (onZoom != null) OpensFullSize(Modifier.align(Alignment.BottomEnd).padding(12.dp))
        }
    }
}

/** Main's corner mark on a map's picture: it opens full size. */
@Composable
private fun OpensFullSize(modifier: Modifier) {
    val shape = RoundedCornerShape(ZoonkRadius.md)
    val colors = MaterialTheme.colorScheme
    Box(
        modifier
            .size(32.dp)
            .clip(shape)
            .background(colors.surface.copy(alpha = 0.9f))
            .border(1.dp, colors.outlineVariant, shape),
        contentAlignment = Alignment.Center,
    ) {
        Icon(painterResource(R.drawable.ic_open_in_full), contentDescription = null, Modifier.size(16.dp), tint = colors.onSurface)
    }
}

/**
 * "We haven't drawn this one yet": the learner's maps are used up and no map like theirs exists, so the gate says so
 * with its one way on, and the closest maps are there to open meanwhile. Nothing offers to make it until the gate lifts.
 */
@Composable
private fun NotDrawn(
    map: OwnMindMap,
    state: OwnMapState,
    actions: OwnMapActions,
) {
    StopHeader(R.string.mindmaps_not_drawn)
    if (state.isGuest) {
        CreateAccountGate(
            title = null,
            onCreateAccount = { actions.navigate(AppRoute.Login) },
            line = stringResource(R.string.mindmaps_used_up_guest),
        )
    } else {
        SubscribeGate(
            title = null,
            onSubscribe = { actions.navigate(AppRoute.Subscription) },
            line = stringResource(R.string.mindmaps_used_up),
        )
    }
    if (map.nearMatches.isNotEmpty()) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            SectionHeader(stringResource(R.string.mindmaps_open_now))
            NearMatches(map.nearMatches) { actions.navigate(AppRoute.PublicMindMap(it)) }
        }
    }
}

/**
 * The closest public maps, two to a row on a phone and three with room, each its picture over its title; fewer to a
 * row where a title's longest word wouldn't fit its tile (a large text size), so no word breaks.
 */
@Composable
private fun NearMatches(
    maps: List<NearMindMap>,
    open: (String) -> Unit,
) {
    val style = MaterialTheme.typography.titleSmall
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val longestWord =
        with(density) {
            maps
                .flatMap { it.title.split(' ') }
                .maxOfOrNull { measurer.measure(it, style, softWrap = false).size.width }
                ?.toDp()
        } ?: 0.dp
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val most = if (maxWidth >= ACTIONS_IN_A_ROW) 3 else 2
        val columns = (most downTo 1).first { it == 1 || (maxWidth - NEAR_GAP * (it - 1)) / it >= longestWord }
        Column(verticalArrangement = Arrangement.spacedBy(NEAR_GAP)) {
            maps.chunked(columns).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(NEAR_GAP)) {
                    row.forEach { near -> NearMatch(near, Modifier.weight(1f)) { open(near.slug) } }
                    repeat(columns - row.size) { Box(Modifier.weight(1f)) }
                }
            }
        }
    }
}

private val NEAR_GAP = 12.dp

@Composable
private fun NearMatch(
    near: NearMindMap,
    modifier: Modifier,
    onClick: () -> Unit,
) {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    Column(
        // Unclipped, so the title under the tile keeps its first letter at the rounded corner.
        modifier.clickable(onClick = onClick, role = Role.Button),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Box(
            Modifier
                .fillMaxWidth()
                .aspectRatio(1f)
                .clip(shape)
                .background(MaterialTheme.colorScheme.surfaceContainerHigh)
                .then(if (near.thumbnailUrl != null) Modifier.border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape) else Modifier),
        ) {
            near.thumbnailUrl?.let { MapPicture(it, contentDescription = null, modifier = Modifier.fillMaxSize()) }
        }
        Text(near.title, style = MaterialTheme.typography.titleSmall)
    }
}

/**
 * Main's page header for a request that made no map: the heading the page starts at, since its top bar names nothing,
 * and the line under it when there's one.
 */
@Composable
private fun StopHeader(
    title: Int,
    line: Int? = null,
) {
    PageHeader(
        stringResource(title),
        line?.let { stringResource(it) },
        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
    )
}

/** A request that made no map: why, in a heading and a line, and the box to ask again. */
@Composable
private fun NoMap(
    title: Int,
    line: Int,
    maker: @Composable (Modifier) -> Unit,
) {
    StopHeader(title, line)
    maker(Modifier)
}

/** The map's menu in the top bar: stopping a private link while it's shared, and deleting the map. */
@Composable
private fun MapMenu(
    map: OwnMindMap,
    actions: OwnMapActions,
    onDelete: () -> Unit,
) {
    var open by remember { mutableStateOf(false) }
    Box {
        MoreButton(onClick = { open = true }, contentDescription = stringResource(R.string.mindmaps_more))
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            if (map.shareCode != null) {
                DropdownMenuItem(
                    text = { Text(stringResource(R.string.mindmaps_stop_sharing)) },
                    onClick = {
                        open = false
                        actions.stopSharing()
                    },
                    leadingIcon = { Icon(painterResource(R.drawable.ic_link), contentDescription = null) },
                )
            }
            DropdownMenuItem(
                text = { Text(stringResource(R.string.mindmaps_delete)) },
                onClick = {
                    open = false
                    onDelete()
                },
                leadingIcon = { Icon(painterResource(R.drawable.ic_delete), contentDescription = null) },
            )
        }
    }
}

/** A private map's link: who can open it, the link itself, the way to copy it, and the way to stop it. */
@Composable
private fun ShareSheet(
    map: OwnMindMap,
    title: String,
    state: OwnMapState,
    actions: OwnMapActions,
) {
    val clipboard = LocalClipboard.current
    val scope = rememberCoroutineScope()
    val language = currentLocale().language
    val link = map.shareCode?.let { AppLink.webUrl("/m/$it", language) }
    TitledSheet(title = stringResource(R.string.mindmaps_share_title), onDismiss = actions.closeShare) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            map.image?.let { MapMark(it.thumbnailUrl, MindMapShown.Ready) }
            Text(title, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
        }
        MindMapLine(stringResource(R.string.mindmaps_share_private))
        link?.let {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                Text(
                    it,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace),
                )
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                onClick = {
                    link ?: return@Button
                    scope.launch {
                        clipboard.setClipEntry(ClipEntry(ClipData.newPlainText(title, link)))
                        actions.copied()
                    }
                },
                modifier = Modifier.fillMaxWidth(),
                enabled = link != null,
                leadingIcon = { ButtonIcon(R.drawable.ic_content_copy) },
            ) { Text(stringResource(R.string.mindmaps_copy_link)) }
            OutlinedButton(onClick = actions.stopSharing, modifier = Modifier.fillMaxWidth(), busy = state.busy) {
                Text(stringResource(R.string.mindmaps_stop_sharing))
            }
        }
    }
}

/** A private map's link stops working; a public map leaves the list but stays anyone's to find. */
@Composable
private fun DeleteDialog(
    isPrivate: Boolean,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.mindmaps_delete_title)) },
        text = { Text(stringResource(if (isPrivate) R.string.mindmaps_delete_private else R.string.mindmaps_delete_public)) },
        confirmButton = { TextButton(onClick = onConfirm) { Text(stringResource(R.string.mindmaps_delete)) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.mindmaps_cancel)) } },
    )
}

/** The system's share sheet with the map's address. */
internal fun android.content.Context.shareLink(url: String) {
    val send =
        Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, url)
        }
    startActivity(Intent.createChooser(send, null))
}
