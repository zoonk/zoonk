package com.zoonk.android.feature.onboarding.start

import android.content.ContentResolver
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.material3.AssistChip
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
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
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.zoonk.android.R
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.certificates.CertificateFiles
import com.zoonk.android.feature.onboarding.AttachedSource
import com.zoonk.android.feature.onboarding.OverBoundMaterial
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.feature.onboarding.Refusal
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.uploadLimit
import com.zoonk.android.feature.subscription.ShownAllowance
import com.zoonk.android.ui.components.AllowanceCells
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.glyphInk
import com.zoonk.android.ui.components.limitLifted
import com.zoonk.android.ui.format.FACT_SEPARATOR
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.Source
import com.zoonk.api.models.SourceReadStatus
import kotlinx.coroutines.delay
import java.io.File
import java.util.UUID
import kotlin.time.Duration.Companion.seconds

/** What the uploads route reads. */
private val ACCEPTED_TYPES =
    arrayOf(
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "text/plain",
        "text/markdown",
        "image/jpeg",
        "image/png",
        "image/webp",
    )

/** A refused or failed attempt: a cap is the shared dated notice (its day, Subscribe); anything else is a line. */
@Composable
private fun AttachFailure(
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
                Refusal.SignUpRequired, is Refusal.GuestBound -> R.string.onboarding_attach_sign_in
                Refusal.AlreadyRead -> R.string.onboarding_attach_already_read
                else -> R.string.onboarding_attach_failed
            },
        ),
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
    )
}

enum class Pasting { Text, Link }

/** What the attach controls are pasting and the words typed so far, held where they should outlive the controls. */
@Stable
class AttachDraft(
    pasting: Pasting? = null,
    text: String = "",
    link: String = "",
) {
    var pasting by mutableStateOf(pasting)
    val text = TextFieldState(text)
    val link = TextFieldState(link)

    fun clear() {
        pasting = null
        text.clearText()
        link.clearText()
    }

    companion object {
        val Saver =
            listSaver<AttachDraft, String>(
                save = { listOf(it.pasting?.name.orEmpty(), it.text.text.toString(), it.link.text.toString()) },
                restore = { (pasting, text, link) -> AttachDraft(Pasting.entries.find { it.name == pasting }, text, link) },
            )
    }
}

@Composable
fun rememberAttachDraft() = rememberSaveable(saver = AttachDraft.Saver) { AttachDraft() }

/**
 * Shared with Today's research ask. [failure] is the last attempt's; [pendingText] says what [pending] waits for. From
 * three [uploads] left the controls draw them, and at none the limit takes their place.
 */
@Composable
fun AttachControls(
    pending: Boolean,
    failure: WriteOutcome<*>?,
    onFile: (PickedFile) -> Unit,
    onText: (String) -> Unit,
    onLink: (String) -> Unit,
    onCreateAccount: () -> Unit,
    onSubscribe: () -> Unit,
    pendingText: String? = null,
    draft: AttachDraft = rememberAttachDraft(),
    uploads: ShownAllowance? = null,
) {
    uploads?.limit?.let { reached ->
        LimitNotice(reached, LimitSubject.Uploads, onCreateAccount, onSubscribe, allowance = uploads, mark = R.drawable.ic_attach_file)
        return
    }

    val resolver = LocalContext.current.contentResolver
    val pasting = draft.pasting
    val limit = failure.uploadLimit
    val enabled = !pending && (limit == null || limitLifted(limit.reached))
    val chipColors = FilterChipDefaults.filterChipColors(labelColor = MaterialTheme.colorScheme.onSurface)
    val picker =
        rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
            uri?.let { onFile(resolver.picked(it)) }
        }
    val camera = rememberPagePhoto(onFile)

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        uploads?.let { UploadsLeft(it) }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            AssistChip(
                onClick = { picker.launch(ACCEPTED_TYPES) },
                enabled = enabled,
                label = { Text(stringResource(R.string.onboarding_upload_file)) },
                leadingIcon = { Icon(painterResource(R.drawable.ic_upload), contentDescription = null, Modifier.size(18.dp)) },
            )
            camera?.let { take ->
                AssistChip(
                    onClick = take,
                    enabled = enabled,
                    label = { Text(stringResource(R.string.onboarding_attach_take_photo)) },
                    leadingIcon = { Icon(painterResource(R.drawable.ic_photo_camera), contentDescription = null, Modifier.size(18.dp)) },
                )
            }
            FilterChip(
                selected = pasting == Pasting.Text,
                onClick = { draft.pasting = if (pasting == Pasting.Text) null else Pasting.Text },
                enabled = enabled,
                colors = chipColors,
                label = { Text(stringResource(R.string.onboarding_paste_text)) },
                leadingIcon = { Icon(painterResource(R.drawable.ic_description), contentDescription = null, Modifier.size(18.dp)) },
            )
            FilterChip(
                selected = pasting == Pasting.Link,
                onClick = { draft.pasting = if (pasting == Pasting.Link) null else Pasting.Link },
                enabled = enabled,
                colors = chipColors,
                label = { Text(stringResource(R.string.onboarding_paste_link)) },
                leadingIcon = { Icon(painterResource(R.drawable.ic_link), contentDescription = null, Modifier.size(18.dp)) },
            )
        }

        when (pasting) {
            Pasting.Text -> {
                PasteField(
                    state = draft.text,
                    label = stringResource(R.string.onboarding_your_text),
                    placeholder = stringResource(R.string.onboarding_paste_text_placeholder),
                    action = stringResource(R.string.onboarding_add_text),
                    enabled = enabled,
                    minLines = 4,
                    maxLength = MAX_PASTED_TEXT_LENGTH,
                    keyboardType = KeyboardType.Text,
                    onAdd = onText,
                )
            }

            Pasting.Link -> {
                PasteField(
                    state = draft.link,
                    label = stringResource(R.string.onboarding_link),
                    placeholder = stringResource(R.string.onboarding_paste_link_placeholder),
                    action = stringResource(R.string.onboarding_add_link),
                    enabled = enabled,
                    minLines = 1,
                    maxLength = MAX_LINK_LENGTH,
                    keyboardType = KeyboardType.Uri,
                    onAdd = onLink,
                )
            }

            null -> {}
        }

        if (pending) {
            Row(
                modifier = Modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                Text(pendingText ?: stringResource(R.string.onboarding_adding_material), style = MaterialTheme.typography.bodyMedium)
            }
        }

        if (failure != null) {
            Box(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) { AttachFailure(failure, onCreateAccount, onSubscribe) }
        }
    }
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

@Composable
private fun PasteField(
    state: TextFieldState,
    label: String,
    placeholder: String,
    action: String,
    enabled: Boolean,
    minLines: Int,
    maxLength: Int,
    keyboardType: KeyboardType,
    onAdd: (String) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedTextField(
            state = state,
            modifier = Modifier.fillMaxWidth(),
            label = label,
            placeholder = { Text(placeholder) },
            maxLength = maxLength,
            lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = minLines, maxHeightInLines = 10),
            keyboardOptions = KeyboardOptions(keyboardType = keyboardType),
        )
        OutlinedButton(onClick = { onAdd(state.text.toString().trim()) }, enabled = enabled && state.text.isNotBlank()) { Text(action) }
    }
}

/** The goal box's paperclip: on Start it opens the material panel, and on a box outside it, Start with the panel open. */
@Composable
fun MaterialButton(
    onClick: () -> Unit,
    enabled: Boolean = true,
    contentDescription: String = stringResource(R.string.onboarding_study_material),
) {
    IconButton(onClick = onClick, enabled = enabled) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.CenterStart) {
            Icon(
                painterResource(R.drawable.ic_attach_file),
                contentDescription = contentDescription,
                modifier = Modifier.glyphInk(R.drawable.ic_attach_file).size(24.dp),
            )
        }
    }
}

/**
 * Material still being read is asked about again every few seconds while its chip is on screen and the app is in the
 * foreground, and at once when the learner comes back, until the reading ends; any other material keeps the status it
 * was added with.
 */
@Composable
fun shownReadStatus(
    sources: KeyedResources<String, Source>,
    item: AttachedSource,
): SourceReadStatus {
    if (item.readStatus != SourceReadStatus.READING) return item.readStatus
    val resource = remember(sources, item.id) { sources[item.id] }
    val state by resource.collectShown()
    val status = state.value?.readStatus ?: item.readStatus
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    if (status == SourceReadStatus.READING) {
        LaunchedEffect(resource, lifecycle) {
            var returned = false
            lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
                if (returned) resource.refresh()
                returned = true
                while (true) {
                    delay(READ_CHECK)
                    resource.refresh()
                }
            }
        }
    }
    return status
}

val READ_CHECK = 3.seconds

/** [attached] as the learner sees it now, each still being read followed until its reading ends. */
@Composable
fun followedReads(
    sources: KeyedResources<String, Source>,
    attached: List<AttachedSource>,
): List<AttachedSource> = attached.map { key(it.id) { it.copy(readStatus = shownReadStatus(sources, it)) } }

/**
 * Removing material takes its own button, never a tap on its name. Material still being read shows a spinner; material
 * with nothing readable in it, or that can't be read anymore ([gone]), is marked, a guest's material past their bounds
 * ([overBound]) says what it's past, and a [limitReached] says why no more can be added.
 */
@Composable
fun AttachedChips(
    items: List<AttachedSource>,
    gone: Set<String>,
    limitReached: Int?,
    onRemove: (String) -> Unit,
    overBound: List<OverBoundMaterial> = emptyList(),
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items.forEach { item ->
                val status =
                    when {
                        item.id in gone -> ToolChipStatus.Gone
                        item.readStatus == SourceReadStatus.UNREADABLE -> ToolChipStatus.Unreadable
                        item.readStatus == SourceReadStatus.READING -> ToolChipStatus.Reading
                        else -> ToolChipStatus.Read
                    }
                AttachedChip(item, status, onRemove)
            }
            overBound.forEach { refused ->
                AttachedChip(
                    AttachedSource(refused.id, refused.title),
                    ToolChipStatus.OverBound,
                    onRemove,
                    reason = overBoundReason(refused.bound),
                )
            }
        }
        if (limitReached != null) {
            Text(
                stringResource(R.string.onboarding_material_limit, formatNumber(limitReached.toDouble(), currentLocale())),
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

/** What to do about attached material that's [gone] or has nothing readable in it; nothing when all of it can be read. */
@Composable
fun UnreadableNote(
    items: List<AttachedSource>,
    gone: Set<String>,
) {
    val missing = items.filter { it.id in gone }
    val unread = items.filter { it.id !in gone && it.readStatus == SourceReadStatus.UNREADABLE }
    if (missing.isEmpty() && unread.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (missing.isNotEmpty()) {
            MaterialNote(
                missing.singleOrNull()?.let { stringResource(R.string.onboarding_material_unreadable_one, materialTitle(it)) }
                    ?: stringResource(R.string.onboarding_material_unreadable_some),
            )
        }
        if (unread.isNotEmpty()) UnreadLine(unreadHint(unread.map { it.title }))
    }
}

/** What to do about material with nothing readable in it ([titles], empty for pasted text), on Start and on Today's ask. */
@Composable
fun unreadHint(titles: List<String>) =
    titles.singleOrNull()?.let {
        stringResource(R.string.onboarding_material_unread_one, it.ifBlank { stringResource(R.string.onboarding_your_text) })
    } ?: stringResource(R.string.onboarding_material_unread_some)

@Composable
fun UnreadLine(hint: String) = MaterialNote(hint)

@Composable
private fun MaterialNote(text: String) {
    Text(
        text,
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
    )
}

@Composable
private fun materialTitle(item: AttachedSource) = item.title.ifBlank { stringResource(R.string.onboarding_your_text) }

private enum class ToolChipStatus { Read, Reading, Unreadable, Gone, OverBound }

/** What a guest's refused material is past, in a few words on its chip. */
@Composable
private fun overBoundReason(bound: String): String =
    stringResource(
        when (bound) {
            "pages" -> R.string.onboarding_over_bound_pages
            "size" -> R.string.onboarding_over_bound_size
            else -> R.string.onboarding_over_bound_characters
        },
    )

@Composable
private fun AttachedChip(
    item: AttachedSource,
    status: ToolChipStatus,
    onRemove: (String) -> Unit,
    reason: String? = null,
) {
    val title = materialTitle(item)
    val unreadable = status != ToolChipStatus.Read && status != ToolChipStatus.Reading
    val state =
        when (status) {
            ToolChipStatus.Read, ToolChipStatus.OverBound -> null
            ToolChipStatus.Reading -> stringResource(R.string.onboarding_material_reading_state)
            ToolChipStatus.Unreadable -> stringResource(R.string.onboarding_material_unreadable_state)
            ToolChipStatus.Gone -> stringResource(R.string.onboarding_material_gone_state)
        }
    val colors = MaterialTheme.colorScheme
    // Main's icons are sized in rem, so they grow with the text; sp converts as the text does, nonlinear scaling included.
    val icon = with(LocalDensity.current) { 16.sp.toDp() }
    Surface(
        shape = RoundedCornerShape(ZoonkRadius.md),
        color = if (unreadable) colors.errorContainer else colors.surfaceContainerHigh,
        contentColor = if (unreadable) colors.onErrorContainer else colors.onSurface,
    ) {
        Row(
            modifier = Modifier.padding(start = 12.dp, end = 4.dp, top = 4.dp, bottom = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (status == ToolChipStatus.Reading) {
                // Drawn inside the icon's box, as main's spinner replaces its icon.
                Box(Modifier.size(icon), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(Modifier.size(icon - 2.dp), color = LocalContentColor.current, strokeWidth = 2.dp)
                }
            } else {
                Icon(
                    painterResource(if (unreadable) R.drawable.ic_error else R.drawable.ic_description),
                    contentDescription = null,
                    modifier = Modifier.size(icon),
                    tint = LocalContentColor.current,
                )
            }
            Text(
                title,
                modifier = Modifier.weight(1f, fill = false).semantics { state?.let { stateDescription = it } },
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                style = MaterialTheme.typography.bodyMedium,
            )
            reason?.let {
                Text(FACT_SEPARATOR.trim(), Modifier.clearAndSetSemantics {}, style = MaterialTheme.typography.bodyMedium)
                Text(it, maxLines = 1, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium))
            }
            // Main's 28dp ✕ keeps the chip at main's height; a tap anywhere in the 48dp target around it still removes.
            CompositionLocalProvider(LocalMinimumInteractiveComponentSize provides Dp.Unspecified) {
                IconButton(onClick = { onRemove(item.id) }, modifier = Modifier.size(icon + 12.dp)) {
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

private fun ContentResolver.picked(uri: Uri): PickedFile {
    var name = uri.lastPathSegment ?: "file"
    var size: Long? = null
    query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { cursor ->
        if (cursor.moveToFirst()) {
            cursor.getString(0)?.let { name = it }
            if (!cursor.isNull(1)) size = cursor.getLong(1)
        }
    }
    return PickedFile(name = name, mimeType = getType(uri), size = size, open = {
        openInputStream(uri)
            ?: throw java.io.IOException("Unreadable $uri")
    })
}

private const val MAX_LINK_LENGTH = 2000
private const val MAX_PASTED_TEXT_LENGTH = 200_000

/**
 * The camera, for a page to photograph: the picture lands in the app's cache, where only the camera app it's lent to can
 * write it, and goes on as a picked file. Null on a device without a camera. The file's place survives the camera
 * taking the screen, and a recreated window, so the photo arrives once.
 */
@Composable
fun rememberPagePhoto(onFile: (PickedFile) -> Unit): (() -> Unit)? {
    val context = LocalContext.current
    if (!context.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) return null
    var pending by rememberSaveable { mutableStateOf<String?>(null) }
    val launcher =
        rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { taken ->
            val path = pending
            pending = null
            val file = path?.let(::File)
            if (taken && file != null && file.length() > 0) {
                onFile(PickedFile(file.name, "image/jpeg", file.length()) { file.inputStream() })
            }
        }
    return {
        val folder = File(context.cacheDir, PHOTO_FOLDER).apply { mkdirs() }
        folder.listFiles()?.forEach { it.delete() }
        val file = File(folder, "${UUID.randomUUID()}.jpg")
        pending = file.absolutePath
        launcher.launch(FileProvider.getUriForFile(context, context.packageName + CertificateFiles.AUTHORITY_SUFFIX, file))
    }
}

private const val PHOTO_FOLDER = "camera"
