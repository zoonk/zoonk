package com.zoonk.android.feature.mindmaps

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import coil3.compose.AsyncImage
import coil3.size.Size
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SaveFailure
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.saves.BookmarkToggle
import com.zoonk.android.feature.saves.SaveWords
import com.zoonk.android.feature.saves.rowBookmarkEdge
import com.zoonk.android.feature.subscription.ShownAllowance
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.PrivatePictures
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.AllowanceItem
import com.zoonk.api.models.LearnerSummary
import com.zoonk.api.models.MindMapImage
import com.zoonk.api.models.MindMapOutline
import java.io.OutputStream
import java.util.UUID

/** A map's picture through the session the screen shows; [thumbnailUrl] keeps the row's picture in view while the original loads; [onLoaded] once it shows. */
@Composable
internal fun MapPicture(
    url: String,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    contentScale: ContentScale = ContentScale.Crop,
    thumbnailUrl: String? = null,
    onLoaded: () -> Unit = {},
) {
    val pictures = LocalPrivatePictures.current ?: return
    val context = LocalContext.current
    val request =
        remember(url, thumbnailUrl, pictures) {
            pictures.images
                .request(context, url, pictures.session, thumbnailUrl)
                .let { if (thumbnailUrl != null) it.newBuilder().size(Size.ORIGINAL).build() else it }
        }

    AsyncImage(
        model = request,
        imageLoader = pictures.images.loader,
        contentDescription = contentDescription,
        modifier = modifier.background(MaterialTheme.colorScheme.surfaceContainerHigh),
        contentScale = contentScale,
        onSuccess = { onLoaded() },
    )
}

/** Main's alt text: the map's title and central idea, or the chapter's title before it has words. */
@Composable
internal fun mindMapAlt(
    outline: MindMapOutline?,
    chapterTitle: String,
): String =
    when {
        outline == null -> {
            stringResource(R.string.mindmaps_alt_chapter, chapterTitle)
        }

        outline.title.trim().lastOrNull() in SENTENCE_ENDS -> {
            stringResource(
                R.string.mindmaps_alt_sentence,
                outline.title,
                outline.centralIdea,
            )
        }

        else -> {
            stringResource(R.string.mindmaps_alt, outline.title, outline.centralIdea)
        }
    }

private val SENTENCE_ENDS = setOf('.', '!', '?', '…')

/**
 * The picture's alt text followed by the map in words, for TalkBack where the outline isn't on
 * screen beside it (main pairs them with `aria-describedby`); a line per idea, so it pauses between.
 */
@Composable
internal fun mindMapDescription(
    outline: MindMapOutline?,
    chapterTitle: String,
): String {
    val alt = mindMapAlt(outline, chapterTitle)
    if (outline == null) return alt
    val inShort = stringResource(R.string.mindmaps_in_short)

    return buildList {
        add(alt)
        outline.branches.forEachIndexed { index, branch ->
            add("${index + 1}. ${branch.title}")
            add(branch.explanation)
            addAll(branch.points)
        }
        outline.comparison?.let { comparison ->
            add(comparison.title)
            comparison.columns.forEach { column ->
                add(column.name)
                addAll(column.points)
            }
        }
        add("$inShort ${outline.summary}")
    }.joinToString("\n")
}

/**
 * Main's `MindMapOutline`: the map in words, a section per branch (its number and title, its line
 * and its points), then the comparison as a table and the gist last. [titled] leads with the map's
 * own title where nothing above names it.
 */
@Composable
internal fun MindMapOutlineText(
    outline: MindMapOutline,
    modifier: Modifier = Modifier,
    titled: Boolean = false,
) {
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant
    val heading = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.SemiBold)
    val number = MaterialTheme.typography.labelMedium.copy(fontFeatureSettings = "tnum")
    // A branch's number and a point's bullet take one width, so their words start on one edge.
    val measurer = rememberTextMeasurer()
    val lead =
        with(LocalDensity.current) {
            measurer
                .measure("0", number)
                .size.width
                .toDp()
        }

    ProvideTextStyle(MaterialTheme.zoonkType.shortReading) {
        Column(modifier, verticalArrangement = Arrangement.spacedBy(32.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (titled) Text(outline.title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
                Text(outline.centralIdea)
            }

            outline.branches.forEachIndexed { index, branch ->
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        Modifier.semantics(mergeDescendants = true) { heading() },
                        horizontalArrangement = Arrangement.spacedBy(OUTLINE_LEAD_GAP),
                    ) {
                        Text(
                            "${index + 1}",
                            Modifier.alignByBaseline().widthIn(min = lead).clearAndSetSemantics {},
                            color = quiet,
                            style = number,
                        )
                        ReadingText(branch.title, Modifier.alignByBaseline(), style = heading)
                    }
                    Text(branch.explanation)
                    Points(branch.points, lead)
                }
            }

            outline.comparison?.let { comparison ->
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    ReadingText(comparison.title, Modifier.semantics { heading() }, style = heading)
                    ComparisonTable(comparison.columns.map { it.name to it.points })
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                val inShort = stringResource(R.string.mindmaps_in_short)
                Text(
                    buildAnnotatedString {
                        withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(inShort) }
                        append(" ")
                        append(outline.summary)
                    },
                )
            }
        }
    }
}

/** The things a map sets side by side, a column each, their points row by row. */
@Composable
private fun ComparisonTable(columns: List<Pair<String, List<String>>>) {
    val rows = columns.maxOfOrNull { it.second.size } ?: 0
    val divider = MaterialTheme.colorScheme.outlineVariant

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            columns.forEach { (name, _) ->
                Text(
                    name,
                    Modifier.weight(1f),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.labelMedium,
                )
            }
        }
        repeat(rows) { row ->
            HorizontalDivider(color = divider)
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                columns.forEach { (_, points) ->
                    Text(points.getOrElse(row) { "" }, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }
}

/** A branch's points, their words on its title's edge. */
@Composable
private fun Points(
    points: List<String>,
    lead: Dp,
) {
    val style = LocalTextStyle.current.copy(color = MaterialTheme.colorScheme.onSurfaceVariant)
    points.forEach { point ->
        Row(horizontalArrangement = Arrangement.spacedBy(OUTLINE_LEAD_GAP)) {
            Text("•", Modifier.widthIn(min = lead).clearAndSetSemantics {}, style = style)
            Text(point, Modifier.weight(1f), style = style)
        }
    }
}

private val OUTLINE_LEAD_GAP = 10.dp

/**
 * Saves a map's picture where the learner picks (the system's Save dialog, which needs no storage
 * permission on any version) and says whether it worked.
 */
@Composable
internal fun rememberSavePicture(
    save: (url: String, to: Uri) -> Unit,
    image: MindMapImage,
    chapterTitle: String,
): () -> Unit {
    val launcher =
        rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument(PICTURE_TYPE)) { uri ->
            if (uri != null) save(image.url, uri)
        }

    return { launcher.launch(mindMapFileName(chapterTitle)) }
}

private const val PICTURE_TYPE = "image/png"

/** Keys reach a screen only from focus inside it; this takes that focus as the screen opens, without a stop for TalkBack. */
@Composable
internal fun KeyFocus() {
    val focus = remember { FocusRequester() }
    Box(Modifier.focusRequester(focus).focusable().clearAndSetSemantics {})
    LaunchedEffect(Unit) { focus.requestFocus() }
}

/** A map's bookmark in its top bar, wherever the map shows: "Save" until it's "Saved". */
@Composable
internal fun MapBookmark(
    saved: Boolean,
    onToggle: () -> Unit,
) {
    BookmarkToggle(saved, stringResource(if (saved) R.string.mindmaps_saved_state else R.string.mindmaps_save), onToggle)
}

/** A saved map's row bookmark, on the row's end edge, named with the map's [title] so TalkBack tells the rows apart. */
@Composable
internal fun MapRowBookmark(
    title: String,
    saved: Boolean,
    onToggle: () -> Unit,
) {
    BookmarkToggle(
        saved,
        stringResource(if (saved) R.string.mindmaps_saved_named else R.string.mindmaps_save_named, title),
        onToggle,
        Modifier.rowBookmarkEdge(),
    )
}

/** A map's own words for saving it, apart from a lesson's. */
@Composable
internal fun mapSaveWords() = SaveWords(stringResource(R.string.mindmaps_save), stringResource(R.string.mindmaps_unsave))

/** A map that can't be made now: why, worded by what ran out, with Create a free account or See Plus where they help. */
@Composable
internal fun MindMapLimit(
    limit: Limit,
    subject: LimitSubject,
    navigate: (AppRoute) -> Unit,
    modifier: Modifier = Modifier,
    allowance: ShownAllowance? = null,
) {
    LimitNotice(
        limit = limit,
        subject = subject,
        onCreateAccount = { navigate(AppRoute.Login) },
        onSubscribe = { navigate(AppRoute.Subscription) },
        modifier = modifier,
        allowance = allowance,
    )
}

/** Follows a map while it's on its way and the screen is started, again whenever what it shows changes. */
@Composable
internal fun FollowWhileOnItsWay(
    maps: MindMapViewModel,
    chapterId: UUID,
    shown: MindMapShown,
) {
    if (!shown.onItsWay) return
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(maps, lifecycle, chapterId, shown) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { maps.follow(chapterId, shown) }
    }
}

/** How many new maps the learner's plan gives a day and over 30 days, as the server counts them, for the page's cells. */
internal data class MapCaps(
    val day: Int?,
    val rolling: Int?,
)

/**
 * What a screen's mind maps need from the app: the store, the session it shows (for its pictures
 * and the polls), the plan's cap on new maps (read only where a map could still be made), the
 * learner's plan (on Plus, rows say a chapter's lessons get written first without counting),
 * the app's snackbars, where a save says how it went, and the files a picture is saved to.
 */
internal class MindMapsHost(
    val store: MindMapStore,
    val session: AuthenticatedSession,
    val pictures: PrivatePictures,
    val cap: @Composable () -> Limit?,
    val tier: @Composable () -> LimitTier,
    private val currentSession: () -> AuthenticatedSession?,
    val mapCaps: @Composable () -> MapCaps? = { null },
    private val snackbars: AppSnackbars = AppSnackbars(),
    private val files: (Uri) -> OutputStream? = { null },
) {
    @Composable
    fun plus(): Boolean = tier() == LimitTier.Plus

    @Composable
    fun maps(goalId: UUID): MindMapViewModel =
        viewModel(key = "mindmaps-$goalId-${session.localId}") { MindMapViewModel(store, session, goalId, currentSession, files) }

    /** A screen that saves maps or pictures is [maps]' visit: what those saves lead to is said while it lasts. */
    @Composable
    fun SavesSaid(maps: MindMapViewModel) {
        VisitOf(maps.visit)
        ActOn(maps.saveFailed) {
            snackbars.show(if (it == SaveFailure.Save) R.string.mindmaps_save_map_failed else R.string.mindmaps_remove_map_failed)
        }
        ActOn(maps.pictureSaved) { snackbars.show(if (it == PictureSave.Saved) R.string.mindmaps_saved else R.string.mindmaps_save_failed) }
    }
}

@Composable
internal fun mindMapsHost(app: AppContainer): MindMapsHost? {
    val session = app.sessions.current ?: return null
    val files = LocalContext.current.applicationContext.contentResolver
    return MindMapsHost(
        store = app.mindMaps,
        session = session,
        pictures = PrivatePictures(app.images, session),
        cap = {
            val allowance by app.subscriptions.allowance.collectShown()
            allowance.value?.reachedCap(AllowanceItem.Kind.MIND_MAP)
        },
        tier = {
            val summary by app.learnerSummary.summary.collectShown()
            when (summary.value?.tier) {
                LearnerSummary.Tier.PLUS -> LimitTier.Plus
                LearnerSummary.Tier.GUEST -> LimitTier.Guest
                else -> LimitTier.Free
            }
        },
        currentSession = { app.sessions.current },
        mapCaps = {
            val allowance by app.subscriptions.allowance.collectShown()
            allowance.value?.item(AllowanceItem.Kind.MIND_MAP)?.let { MapCaps(it.dailyLimit?.toInt(), it.rollingLimit?.toInt()) }
        },
        snackbars = app.snackbars,
        files = files::openOutputStream,
    )
}
