package com.zoonk.android.feature.onboarding.start

import android.content.ContentResolver
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalMinimumInteractiveComponentSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import androidx.core.net.toUri
import coil3.compose.AsyncImage
import com.zoonk.android.R
import com.zoonk.android.app.HoldsWork
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.certificates.CertificateFiles
import com.zoonk.android.feature.onboarding.MaterialKind
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.feature.onboarding.Refusal
import com.zoonk.android.feature.onboarding.UPLOAD_CONTENT_TYPES
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.uploadLimit
import com.zoonk.android.feature.subscription.ShownAllowance
import com.zoonk.android.feature.subscription.shownAllowance
import com.zoonk.android.ui.components.AllowanceCells
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.LinkText
import com.zoonk.android.ui.components.LocalControlsBesideWords
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.glyphInk
import com.zoonk.android.ui.components.largeButtonHeight
import com.zoonk.android.ui.components.limitLifted
import com.zoonk.android.ui.components.statusLink
import com.zoonk.android.ui.format.FACT_SEPARATOR
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.AllowanceItem
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.Source
import com.zoonk.api.models.SourceReadStatus
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.time.LocalDateTime
import java.time.temporal.ChronoUnit
import java.util.UUID

/**
 * The goal box's paperclip: a menu of the three ways to add material (a photo taken now, one from the library, a file).
 * A learner without an account gets [onSignUp] instead, which shows the sign-up line under the box. [openAtStart]
 * opens the menu once, for a paperclip pressed on a goal box outside Start.
 */
@Composable
fun AttachButton(
    onFile: (PickedFile, preview: String?) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    onSignUp: (() -> Unit)? = null,
    openAtStart: Boolean = false,
    trigger: (@Composable (open: () -> Unit) -> Unit)? = null,
) {
    val context = LocalContext.current
    val add = rememberPickedFiles { files -> files.forEach { (file, uri) -> onFile(file, uri.takeIf { file.isImage }) } }
    var open by rememberSaveable { mutableStateOf(false) }
    var opened by rememberSaveable { mutableStateOf(false) }
    if (openAtStart && !opened && onSignUp == null) {
        LaunchedEffect(Unit) {
            opened = true
            open = true
        }
    }
    // Where the camera writes the photo, kept across the camera's own activity taking the screen.
    var photo by rememberSaveable { mutableStateOf<String?>(null) }
    val camera =
        rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { taken ->
            val uri = photo?.toUri()
            photo = null
            if (taken && uri != null) add(listOf(uri))
        }
    val library =
        rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> uri?.let { add(listOf(it)) } }
    val files =
        rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> uri?.let { add(listOf(it)) } }
    val hasCamera = remember(context) { context.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY) }

    Box(modifier) {
        val show = { onSignUp?.invoke() ?: run { open = true } }
        if (trigger == null) PaperclipButton(onClick = show, enabled = enabled) else trigger(show)
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            if (hasCamera) {
                AttachItem(R.string.onboarding_attach_take_photo, R.drawable.ic_photo_camera) {
                    open = false
                    val uri = cameraFile(context)
                    photo = uri.toString()
                    camera.launch(uri)
                }
            }
            AttachItem(R.string.onboarding_attach_photo_library, R.drawable.ic_photo_library) {
                open = false
                library.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
            }
            AttachItem(R.string.onboarding_attach_choose_file, R.drawable.ic_description) {
                open = false
                files.launch((UPLOAD_CONTENT_TYPES + ANDROID_CSV_TYPE).toTypedArray())
            }
        }
    }
}

/** The paperclip itself; on a goal box outside Start it takes the words to Start with its menu open. */
@Composable
fun PaperclipButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    // On its own row the glyph lines up with the words' start; beside the words it sits centered, as main's at `@xl`.
    val edge = if (LocalControlsBesideWords.current) Alignment.Center else Alignment.CenterStart
    IconButton(onClick = onClick, modifier = modifier.fillMaxHeight().size(largeButtonHeight()), enabled = enabled) {
        Box(Modifier.fillMaxSize(), contentAlignment = edge) {
            Icon(
                painterResource(R.drawable.ic_attach_file),
                contentDescription = stringResource(R.string.onboarding_attach_material),
                modifier = Modifier.glyphInk(R.drawable.ic_attach_file).size(24.dp),
            )
        }
    }
}

@Composable
private fun AttachItem(
    label: Int,
    icon: Int,
    onClick: () -> Unit,
) = DropdownMenuItem(
    text = { Text(stringResource(label)) },
    onClick = onClick,
    leadingIcon = { Icon(painterResource(icon), contentDescription = null) },
)

/** A photo's own file in the cache, named as a camera names one, which the app's file provider lends the camera. */
fun cameraFile(context: android.content.Context): Uri {
    // A file name, never shown as a date: the ISO time's digits, as "20261209_193015".
    val digits =
        LocalDateTime
            .now()
            .truncatedTo(ChronoUnit.SECONDS)
            .toString()
            .filter(Char::isDigit)
    val taken = "${digits.take(8)}_${digits.drop(8).padEnd(6, '0')}"
    val file = File(context.cacheDir, "camera/${UUID.randomUUID()}/IMG_$taken.jpg").apply { parentFile?.mkdirs() }
    return FileProvider.getUriForFile(context, context.packageName + CertificateFiles.AUTHORITY_SUFFIX, file)
}

/** A chip as the box shows it now: its material and how its reading went. */
data class ShownChip(
    val chip: MaterialChip,
    val status: ChipStatus,
)

enum class ChipStatus { Read, Reading, Unreadable, Gone, OverBound }

/** [chips] as the learner sees them now, each one still being read followed until its reading ends. */
@Composable
fun followedChips(
    sources: KeyedResources<String, Source>,
    chips: List<MaterialChip>,
    gone: Set<String> = emptySet(),
): List<ShownChip> =
    chips.map { chip ->
        val read =
            chip.source?.let { source -> key(source.id) { shownReadStatus(sources, source) } }
        ShownChip(
            chip,
            when {
                chip.adding -> ChipStatus.Reading
                chip.overBound != null -> ChipStatus.OverBound
                chip.key in gone -> ChipStatus.Gone
                read == SourceReadStatus.UNREADABLE -> ChipStatus.Unreadable
                read == SourceReadStatus.READING -> ChipStatus.Reading
                else -> ChipStatus.Read
            },
        )
    }

/**
 * The material in a goal box, under its words. A tap on pasted text opens it; removing takes the ✕, never a tap on its
 * name. Without [onRemove] the chips are a quiet line of what goes with the goal.
 */
@Composable
fun MaterialChips(
    chips: List<ShownChip>,
    modifier: Modifier = Modifier,
    onRemove: ((String) -> Unit)? = null,
    onOpen: ((String) -> Unit)? = null,
) {
    HoldsWork(onRemove != null && chips.isNotEmpty())
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        chips.forEach { shown -> key(shown.chip.key) { MaterialChipView(shown, onRemove, onOpen) } }
    }
}

@Composable
private fun MaterialChipView(
    shown: ShownChip,
    onRemove: ((String) -> Unit)?,
    onOpen: ((String) -> Unit)?,
) {
    val chip = shown.chip
    val title = chipTitle(chip)
    val unreadable = shown.status != ChipStatus.Read && shown.status != ChipStatus.Reading
    val state =
        when (shown.status) {
            ChipStatus.Read, ChipStatus.OverBound -> null
            ChipStatus.Reading -> stringResource(R.string.onboarding_material_reading_state)
            ChipStatus.Unreadable -> stringResource(R.string.onboarding_material_unreadable_state)
            ChipStatus.Gone -> stringResource(R.string.onboarding_material_gone_state)
        }
    // Main's icons are sized in rem, so they grow with the text; sp converts as the text does, nonlinear scaling included.
    val icon = with(LocalDensity.current) { 16.sp.toDp() }
    val opens = onOpen.takeIf { chip.text != null }
    val openLabel = stringResource(R.string.onboarding_open_text)
    val reason = chip.overBound?.let { overBoundReason(it) }
    val reasonStyle = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium)
    val measurer = rememberTextMeasurer()
    val name: @Composable (Modifier) -> Unit = { modifier ->
        Text(
            title,
            modifier =
                modifier
                    .padding(vertical = if (onRemove == null) 4.dp else 0.dp)
                    .semantics { state?.let { stateDescription = it } },
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
    BoxWithConstraints {
        // What a guest's material is past goes beside its name while a few letters of the name still fit, and under it
        // once it doesn't, as at large text sizes: the chip never shows the reason without the name.
        val reasonWidth =
            reason?.let {
                with(LocalDensity.current) {
                    measurer
                        .measure(reason, reasonStyle)
                        .size.width
                        .toDp()
                }
            }
        val stacked = reasonWidth != null && maxWidth - (icon * 2 + 12.dp * 3 + 4.dp + 6.dp * 3) - reasonWidth < icon * 4
        MaterialChipSurface(unreadable) {
            Row(
                modifier =
                    Modifier
                        .then(
                            if (opens != null) {
                                Modifier
                                    .clickable { opens(chip.key) }
                                    .semantics { onClick(label = openLabel, action = null) }
                            } else {
                                Modifier
                            },
                        ).padding(start = 12.dp, end = if (onRemove == null) 12.dp else 4.dp, top = 4.dp, bottom = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                ChipMark(chip, shown.status, unreadable, icon)
                when {
                    reason == null -> {
                        name(Modifier.weight(1f, fill = false))
                    }

                    stacked -> {
                        Column(Modifier.weight(1f, fill = false)) {
                            name(Modifier)
                            Text(reason, style = reasonStyle)
                        }
                    }

                    else -> {
                        name(Modifier.weight(1f, fill = false))
                        Text(FACT_SEPARATOR.trim(), Modifier.clearAndSetSemantics {}, style = MaterialTheme.typography.bodyMedium)
                        Text(reason, maxLines = 1, style = reasonStyle)
                    }
                }
                onRemove?.let { remove ->
                    // Main's 28dp ✕ keeps the chip at main's height; a tap anywhere in the 48dp target around it still removes.
                    CompositionLocalProvider(LocalMinimumInteractiveComponentSize provides Dp.Unspecified) {
                        IconButton(onClick = { remove(chip.key) }, modifier = Modifier.size(icon + 12.dp)) {
                            Icon(
                                painterResource(R.drawable.ic_close),
                                contentDescription = stringResource(R.string.onboarding_remove_material, title),
                                modifier = Modifier.size(icon),
                            )
                        }
                    }
                }
            }
        }
    }
}

/** The chip's ground: red for material that can't go, as it is, quiet otherwise. */
@Composable
private fun MaterialChipSurface(
    unreadable: Boolean,
    content: @Composable () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    Surface(
        shape = RoundedCornerShape(ZoonkRadius.md),
        color = if (unreadable) colors.errorContainer else colors.surfaceContainerHigh,
        contentColor = if (unreadable) colors.onErrorContainer else colors.onSurface,
        content = content,
    )
}

/** The kind's mark, a photo's own picture once it loads, a spinner while it's added or read, or the error mark. */
@Composable
private fun ChipMark(
    chip: MaterialChip,
    status: ChipStatus,
    unreadable: Boolean,
    size: Dp,
) {
    Box(Modifier.size(size), contentAlignment = Alignment.Center) {
        when {
            status == ChipStatus.Reading -> {
                // Drawn inside the mark's box, as main's spinner replaces its icon: nothing moves when it ends.
                CircularProgressIndicator(Modifier.size(size - 2.dp), color = LocalContentColor.current, strokeWidth = 2.dp)
            }

            unreadable -> {
                Icon(painterResource(R.drawable.ic_error), contentDescription = null, tint = LocalContentColor.current)
            }

            chip.kind == MaterialKind.Photo && chip.preview != null -> {
                Icon(painterResource(R.drawable.ic_image), contentDescription = null, tint = LocalContentColor.current)
                AsyncImage(
                    model = chip.preview,
                    contentDescription = null,
                    modifier = Modifier.fillMaxSize().clip(RoundedCornerShape(ZoonkRadius.sm)),
                    contentScale = ContentScale.Crop,
                )
            }

            else -> {
                Icon(painterResource(chip.kind.mark), contentDescription = null, tint = LocalContentColor.current)
            }
        }
    }
}

@Composable
private fun overBoundReason(bound: String): String =
    stringResource(
        when (bound) {
            "pages" -> R.string.onboarding_over_bound_pages
            "size" -> R.string.onboarding_over_bound_size
            else -> R.string.onboarding_over_bound_characters
        },
    )

/** A paste is a note with lines (`sticky_note_2`): main's `NotepadText`, Apple's `text.pad.header`. */
private val MaterialKind.mark
    get() =
        when (this) {
            MaterialKind.File -> R.drawable.ic_description
            MaterialKind.Photo -> R.drawable.ic_image
            MaterialKind.Link -> R.drawable.ic_link
            MaterialKind.Text -> R.drawable.ic_sticky_note_2
        }

@Composable
fun chipTitle(chip: MaterialChip) = chip.title.ifBlank { stringResource(R.string.onboarding_your_text) }

/**
 * Pasted text, opened from its chip: all of it, to read. It goes back into the box only while the words and it fit
 * there ([canPutBack]); otherwise it can only leave.
 */
@Composable
@Suppress("LoudOtherAction") // A sheet's own actions, as main's sheet draws them.
fun HeldTextSheet(
    text: String,
    canPutBack: Boolean,
    onPutBack: () -> Unit,
    onRemove: () -> Unit,
    onDismiss: () -> Unit,
) {
    TitledSheet(
        title = stringResource(R.string.onboarding_your_text),
        onDismiss = onDismiss,
        footer = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (canPutBack) {
                    Button(onClick = onPutBack, modifier = Modifier.fillMaxWidth(), size = ButtonSize.Large) {
                        Text(stringResource(R.string.onboarding_put_back_text))
                    }
                }
                OutlinedButton(onClick = onRemove, modifier = Modifier.fillMaxWidth(), size = ButtonSize.Large) {
                    Text(stringResource(R.string.onboarding_remove_text))
                }
            }
        },
    ) {
        SelectionContainer {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                text.lineSequence().forEach { line -> Text(line, style = MaterialTheme.typography.bodyLarge) }
            }
        }
    }
}

/**
 * What a screen reader hears as material comes in or is refused for room. It's drawn with the chips, which are always
 * in the box when it speaks, so it never takes a line of its own under the box.
 */
@Composable
fun ComposerAnnouncements(composer: MaterialComposer) {
    composer.added?.let { added ->
        key(added.key) { ActivityAnnouncement(stringResource(R.string.onboarding_material_added, chipTitle(added))) }
    }
    composer.note?.takeIf { it.refusal == ComposerRefusal.Full }?.let { note ->
        key(note.count) {
            ActivityAnnouncement(
                stringResource(R.string.onboarding_material_limit, formatNumber(composer.capacity.toDouble(), currentLocale())),
            )
        }
    }
}

/**
 * What shows under a box that holds material: the uploads left ([showsLeft]: a goal's box says it once a file or link is
 * in it, a box only for material from the start), the one line that says why the last add didn't work ([showsFailure]), a
 * refusal, an account for a guest's material past their bounds, and what a learner whose box can't take material
 * ([canAttach] false: a guest's goal box) does to add it. With none of them it draws nothing, so the space under the box
 * stays the same.
 */
@Composable
fun ComposerNotes(
    composer: MaterialComposer,
    uploads: ShownAllowance?,
    canAttach: Boolean,
    signUpAsked: Boolean,
    onCreateAccount: () -> Unit,
    onSubscribe: () -> Unit,
    showsLeft: Boolean = composer.hasUpload,
    showsFailure: Boolean = true,
) {
    val failure = composer.failure?.takeIf { showsFailure }?.takeUnless { limitLifted(it.uploadLimit?.reached) }
    val refused = failure.uploadLimit != null
    val capped = uploads?.limit?.takeIf { canAttach && !refused }
    val signUp = !canAttach && (signUpAsked || composer.chips.isNotEmpty())
    val left = uploads?.takeIf { canAttach && !refused && capped == null && showsLeft }
    val overBound = composer.overBound
    // A box that holds one piece says so by giving its words' room to it: no count to read.
    val full = composer.isFull && composer.capacity > 1
    val tooLong = composer.note?.takeIf { it.refusal == ComposerRefusal.TooLong }
    if (!signUp && capped == null && left == null && !full && tooLong == null && failure == null && overBound == 0) return

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (signUp) SignUpPrompt(holding = composer.chips.isNotEmpty(), onCreateAccount = onCreateAccount)
        capped?.let {
            LimitNotice(it, LimitSubject.Uploads, onCreateAccount, onSubscribe, allowance = uploads, mark = R.drawable.ic_attach_file)
        }
        left?.let { UploadsLeft(it) }
        if (full) {
            Text(
                stringResource(R.string.onboarding_material_limit, formatNumber(composer.capacity.toDouble(), currentLocale())),
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        tooLong?.let { note ->
            key(note.count) {
                InlineFailure(stringResource(R.string.onboarding_paste_too_long))
            }
        }
        failure?.let {
            Box(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) { AttachFailure(it, onCreateAccount, onSubscribe) }
        }
        if (overBound > 0) OverBoundNote(overBound, onCreateAccount)
    }
}

/** Under a guest's material refused whole: an account adds it, and the words they typed stay. */
@Composable
private fun OverBoundNote(
    count: Int,
    onCreateAccount: () -> Unit,
) {
    val ink = MaterialTheme.colorScheme.onSurface
    val link = stringResource(R.string.onboarding_create_account)
    LinkText(
        buildAnnotatedString {
            withStyle(SpanStyle(color = ink)) { append(statusLink(link, onCreateAccount)) }
            append(" ")
            append(pluralStringResource(R.plurals.onboarding_to_add_material, count))
        },
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}

/** A refused or failed attempt: a cap is the shared dated notice (its day, Subscribe); anything else is a line. */
@Composable
fun AttachFailure(
    failure: WriteOutcome<*>,
    onCreateAccount: () -> Unit,
    onSubscribe: () -> Unit,
) {
    val refusal = (failure as? WriteOutcome.Refused)?.refusal
    if (refusal is Refusal.Limit) {
        LimitNotice(refusal.limit.reached, LimitSubject.Uploads, onCreateAccount, onSubscribe, mark = R.drawable.ic_attach_file)
        return
    }
    Text(
        stringResource(
            when (refusal) {
                Refusal.SlowDown -> R.string.onboarding_attach_slow_down
                Refusal.Unsupported -> R.string.onboarding_attach_unsupported
                Refusal.UnreadableLink -> R.string.onboarding_attach_unreadable_link
                Refusal.SignUpRequired -> R.string.onboarding_attach_sign_in
                Refusal.AlreadyRead -> R.string.onboarding_attach_already_read
                else -> R.string.onboarding_attach_failed
            },
        ),
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
    )
}

/**
 * The uploads left as this box sees them: a file or link counts as it starts, so the count moves once, and is given back
 * if it fails. One that landed counts until a new [read] of the allowance does.
 */
@Composable
fun MaterialComposer.shownUploads(read: AllowanceResponse?): ShownAllowance? {
    val current = allowance?.collectShown()?.value?.value ?: read
    // A reused file can return exactly the same allowance.
    val counted = remember(current, allowance?.revision) { landedUploads }
    val uploads = current.shownAllowance(AllowanceItem.Kind.UPLOAD, spent = addingUploads + landedUploads - counted)
    return uploads?.takeUnless { limitLifted(it.limit) }
}

@Composable
fun MaterialComposer.canUpload(uploads: ShownAllowance?): Boolean {
    val limit = failure.uploadLimit?.reached
    return uploads?.limit == null && (limit == null || limitLifted(limit))
}

@Composable
private fun UploadsLeft(uploads: ShownAllowance) {
    val count = formatNumber(uploads.left.toDouble(), currentLocale())
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        AllowanceCells(uploads.left, uploads.total)
        Text(
            pluralStringResource(R.plurals.onboarding_uploads_left, uploads.left, count),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.zoonkType.data.withTabularFigures(),
        )
    }
}

/**
 * Material needs an account: one sentence whose verb is the link that makes one. While a guest is [holding] material,
 * it says the account sends it with their goal; their words and material are kept for their return.
 */
@Composable
fun SignUpPrompt(
    holding: Boolean = false,
    onCreateAccount: () -> Unit,
) {
    val link = stringResource(R.string.onboarding_create_account)
    val sentence =
        stringResource(if (holding) R.string.onboarding_material_sign_up_holding else R.string.onboarding_material_sign_up, link)
    val at = sentence.indexOf(link)
    val ink = MaterialTheme.colorScheme.onSurface
    LinkText(
        buildAnnotatedString {
            if (at < 0) {
                append(sentence)
            } else {
                append(sentence.take(at))
                withStyle(SpanStyle(color = ink)) { append(statusLink(link, onCreateAccount)) }
                append(sentence.drop(at + link.length))
            }
        },
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}

/** What many Android versions call a CSV file, which the API knows as `text/csv`. */
private const val ANDROID_CSV_TYPE = "text/comma-separated-values"

/** Off the main thread: what holds the file may be a cloud drive, which answers when it can. */
suspend fun ContentResolver.picked(uri: Uri): PickedFile =
    withContext(Dispatchers.IO) {
        var name = uri.lastPathSegment ?: "file"
        var size: Long? = null
        query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                cursor.getString(0)?.let { name = it }
                if (!cursor.isNull(1)) size = cursor.getLong(1)
            }
        }
        val mimeType = getType(uri).let { if (it == ANDROID_CSV_TYPE) "text/csv" else it }
        PickedFile(name = name, mimeType = mimeType, size = size, open = {
            openInputStream(uri)
                ?: throw java.io.IOException("Unreadable $uri")
        })
    }

/** Hands over what was picked, with its address, once it's known what each is. A window recreated meanwhile asks again. */
@Composable
fun rememberPickedFiles(onFiles: (List<Pair<PickedFile, String>>) -> Unit): (List<Uri>) -> Unit {
    val resolver = LocalContext.current.contentResolver
    val current by rememberUpdatedState(onFiles)
    var waiting by rememberSaveable { mutableStateOf(emptyList<String>()) }
    LaunchedEffect(waiting) {
        if (waiting.isEmpty()) return@LaunchedEffect
        val files = waiting.map { resolver.picked(it.toUri()) to it }
        waiting = emptyList()
        current(files)
    }
    return { uris -> waiting = waiting + uris.map(Uri::toString) }
}

private val PickedFile.isImage get() = mimeType?.startsWith("image/") == true
