package com.zoonk.android.feature.people

import android.content.ClipData
import android.view.Window
import android.view.WindowManager
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.DialogWindowProvider
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.shareLink
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.api.models.OwnPage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Held up to someone's phone: a card whose biggest thing is the code, as bright as the screen goes while it shows. */
@Composable
internal fun ShareSheet(
    page: OwnPage,
    pages: OwnPageViewModel,
    app: AppContainer,
) {
    val state by app.ownPage.share.collectShown()
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val clipboard = LocalClipboard.current
    var isCopied by remember { mutableStateOf(false) }
    val read by app.ownPage.share.freshState
        .collectAsStateWithLifecycle()
    val share = state.value?.takeIf { it.isFor(page, read) }
    LaunchedEffect(isCopied) {
        if (isCopied) {
            delay(COPIED_FOR)
            isCopied = false
        }
    }

    TitledSheet(
        page.name,
        onDismiss = pages::close,
        line = page.now?.let { stringResource(R.string.people_headline, it.title, it.placeName) },
        footer =
            share?.let { (address) ->
                {
                    SheetFooter(failure = null) {
                        Button(
                            onClick = { context.shareLink(address.url, page.name) },
                            modifier = Modifier.fillMaxWidth(),
                            size = ButtonSize.Large,
                            leadingIcon = { ButtonIcon(R.drawable.ic_share) },
                        ) { Text(stringResource(R.string.people_share)) }
                        OutlinedButton(
                            onClick = {
                                scope.launch {
                                    clipboard.setClipEntry(ClipEntry(ClipData.newPlainText(address.label, address.url)))
                                    isCopied = true
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                            size = ButtonSize.Large,
                            leadingIcon = { ButtonIcon(if (isCopied) R.drawable.ic_check else R.drawable.ic_content_copy) },
                        ) {
                            Text(
                                stringResource(if (isCopied) R.string.people_copied else R.string.people_copy),
                                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                            )
                        }
                    }
                }
            },
    ) {
        when {
            share != null -> {
                val (address, code) = share
                FullBrightness()
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    ScanCode(
                        code,
                        stringResource(R.string.people_code_for, address.label),
                        Modifier.widthIn(max = CODE_WIDTH).fillMaxWidth().clip(RoundedCornerShape(ZoonkRadius.xl)),
                    ) { size ->
                        PersonPhoto(
                            page.name,
                            page.photoUrl.takeIf { page.photoState == OwnPage.PhotoState.SHOWN },
                            size,
                            fill = CODE_PHOTO_FILL,
                            ink = CODE_PHOTO_INK,
                        )
                    }
                    Text(
                        address.label,
                        Modifier.fillMaxWidth(),
                        textAlign = TextAlign.Center,
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                    )
                }
            }

            read is LoadState.Failed || state is LoadState.Failed || state == LoadState.Empty -> {
                LoadFailedMessage(onRetry = { scope.launch { app.ownPage.share.refresh() } }, inBar = false)
            }

            else -> {
                Box(Modifier.fillMaxWidth().padding(vertical = 96.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            }
        }
    }
}

/** A dim screen is hard to scan. It goes back to how bright they keep it once this leaves. */
@Composable
private fun FullBrightness() {
    val view = LocalView.current
    val activity = LocalActivity.current
    DisposableEffect(view, activity) {
        // The sheet has a window of its own, which is the one in front.
        val windows = listOfNotNull((view.parent as? DialogWindowProvider)?.window, activity?.window)
        val before = windows.map { it.attributes.screenBrightness }
        windows.forEach { it.brighten(WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_FULL) }
        onDispose { windows.forEachIndexed { index, window -> window.brighten(before[index]) } }
    }
}

private fun Window.brighten(brightness: Float) {
    attributes = attributes.apply { screenBrightness = brightness }
}

private const val COPIED_FOR = 2_000L
private val CODE_WIDTH = 360.dp
private val CODE_PHOTO_FILL = Color(0xFFF1F1F0)
private val CODE_PHOTO_INK = Color(0xFF55555A)
