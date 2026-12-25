package com.zoonk.schools.student.signing

import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.data.MutationResult
import com.zoonk.android.ui.components.TextButton
import com.zoonk.schools.R
import com.zoonk.schools.api.models.Signing
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.StudentStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.time.Duration.Companion.seconds
import com.zoonk.android.R as ZoonkR

/** Long enough for its 20 megabytes on a slow connection. */
private val PATIENCE = 90.seconds

private val WIDE = 640.dp
private val WIDTH = 280.dp
private val HEIGHT = 392.dp

/** A student's one choice of having their lessons signed, kept with them for any device. */
@Stable
internal class SigningChoice(
    private val signing: Signing,
    private val students: StudentStore,
    private val snackbars: AppSnackbars,
    private val scope: CoroutineScope,
    open: MutableState<Boolean>,
) {
    val name get() = signing.name
    var isOn by mutableStateOf(signing.isOn)
        private set
    var isOpen by open
    private var isMath by mutableStateOf(signing.isMath)

    fun switchTo(next: Boolean) {
        show(next)
        scope.launch {
            when (val saved = students.switchSigning(signing, next)) {
                is MutationResult.Done -> {
                    isMath = saved.value.isMath
                }

                is MutationResult.Failed -> {
                    show(!next)
                    snackbars.show(ZoonkR.string.suggestion_save_failed)
                }

                MutationResult.Obsolete -> {}
            }
        }
    }

    /** Whoever turns it on wants it now. On the next page it waits for a press. */
    private fun show(next: Boolean) {
        isOn = next
        isOpen = next
    }

    fun write(words: String?): String? = if (isMath) words?.let(::writeFractions) else words
}

/** Null where nothing signs what's on the screen. */
@Composable
internal fun rememberSigning(
    signing: Signing?,
    app: SchoolsContainer,
): SigningChoice? {
    val scope = rememberCoroutineScope()
    // A place that signs with a translator this build doesn't have.
    if (signing == null || signing.translator != Signing.Translator.VLIBRAS) return null
    // Open is this page's own, and stays when a tablet is turned.
    val open = rememberSaveable { mutableStateOf(false) }
    return remember(signing) { SigningChoice(app.students.latestSigning(signing), app.students, app.snackbars, scope, open) }
}

/** In the menu of a lesson, practice and a test. */
@Composable
internal fun SigningItem(
    choice: SigningChoice,
    close: () -> Unit,
) {
    DropdownMenuItem(
        text = { Text(choice.name) },
        onClick = {
            choice.switchTo(!choice.isOn)
            close()
        },
        modifier = Modifier.semantics { toggleableState = ToggleableState(choice.isOn) },
        leadingIcon = { Icon(painterResource(ZoonkR.drawable.ic_back_hand), contentDescription = null) },
        trailingIcon = { if (choice.isOn) Icon(painterResource(ZoonkR.drawable.ic_check), contentDescription = null) },
    )
}

/** Opens and closes it, beside the menu. [words] is null while there's nothing to sign, such as a question a teacher wrote. */
@Composable
internal fun SignButton(
    choice: SigningChoice?,
    words: String?,
) {
    if (choice == null || !choice.isOn || words == null) return
    TextButton(
        onClick = { choice.isOpen = !choice.isOpen },
        modifier = Modifier.semantics { selected = choice.isOpen },
    ) { Text(choice.name) }
}

/**
 * The translator over what's on the screen, for a student who turned it on. It loads on the first press and never before, since
 * it's heavy, and stays for the visit. While it's open it follows the page.
 */
@Composable
internal fun Signed(
    choice: SigningChoice?,
    words: String?,
    content: @Composable () -> Unit,
) {
    Box(Modifier.fillMaxSize()) {
        content()
        if (choice != null && choice.isOn) Signer(choice, choice.write(words), Modifier.align(Alignment.BottomEnd))
    }
}

@Composable
private fun Signer(
    choice: SigningChoice,
    words: String?,
    modifier: Modifier,
) {
    val context = LocalContext.current
    var translator by remember { mutableStateOf<Translator?>(null) }
    val isShown = choice.isOpen && words != null
    LaunchedEffect(isShown) {
        if (!isShown) return@LaunchedEffect
        // One that failed is asked for again from nothing.
        if (translator?.state == Translator.State.Failed) {
            translator?.close()
            translator = null
        }
        val opened = translator ?: Translator.open(context, "index.html").also { translator = it }
        delay(PATIENCE)
        opened?.giveUp()
    }
    DisposableEffect(Unit) { onDispose { translator?.close() } }
    val shown = translator
    LaunchedEffect(shown, words, choice.isOpen) { if (choice.isOpen && words != null) shown?.sign(words) }
    LaunchedEffect(shown?.isClosed) { if (shown?.isClosed == true) choice.isOpen = false }
    // It stays in memory while it's hidden, and out of the way of a finger and of TalkBack.
    if (shown == null || !isShown) return

    val pixels = LocalWindowInfo.current.containerSize.width
    val density = LocalDensity.current
    // Main's `scale-80`: it's laid out whole, and a phone shows it smaller.
    val scale = if (with(density) { pixels.toDp() } < WIDE) 0.8f else 1f
    Box(modifier.padding(end = 8.dp, bottom = 96.dp).size(WIDTH * scale, HEIGHT * scale)) {
        // Behind it, since its own page covers this as soon as there is one.
        if (shown.state == Translator.State.Loading) CircularProgressIndicator(Modifier.align(Alignment.Center))
        AndroidView(
            factory = { context ->
                (shown.view.parent as? ViewGroup)?.removeView(shown.view)
                // Shrunk by Android and not by Compose, whose touches would land where the whole one's buttons are.
                shown.view.pivotX = 0f
                shown.view.pivotY = 0f
                val size = with(density) { FrameLayout.LayoutParams(WIDTH.roundToPx(), HEIGHT.roundToPx()) }
                FrameLayout(context).apply { addView(shown.view, size) }
            },
            modifier = Modifier.fillMaxSize(),
            update = {
                shown.view.scaleX = scale
                shown.view.scaleY = scale
            },
        )
        if (shown.state == Translator.State.Failed) {
            Text(
                stringResource(R.string.school_signing_failed),
                Modifier
                    .align(Alignment.BottomCenter)
                    .background(MaterialTheme.colorScheme.surfaceContainer, RoundedCornerShape(12.dp))
                    .padding(12.dp)
                    .semantics { liveRegion = LiveRegionMode.Polite },
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}
