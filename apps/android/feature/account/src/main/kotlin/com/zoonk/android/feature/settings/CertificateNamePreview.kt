package com.zoonk.android.feature.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.theme.ZoonkRadius

/**
 * Main's certificate preview on Profile: where the name prints, white in dark mode as the real
 * sheet is, with the name as it's typed. TalkBack hears the field's own label instead.
 */
@Composable
internal fun CertificateNamePreview(
    name: String,
    modifier: Modifier = Modifier,
) {
    val shown = name.trim()
    val sheet = RoundedCornerShape(ZoonkRadius.md)
    val dark = MaterialTheme.colorScheme.background.luminance() < 0.5f

    Column(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(ZoonkRadius.xl))
            .background(MaterialTheme.colorScheme.surfaceVariant)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        BoxWithConstraints(Modifier.fillMaxWidth().clearAndSetSemantics {}) {
            val unit = maxWidth / 100
            val nameStyle = if (maxWidth < 320.dp) MaterialTheme.typography.titleMedium else MaterialTheme.typography.headlineSmall
            Column(
                Modifier
                    .fillMaxWidth()
                    .heightIn(min = maxWidth / SHEET_RATIO)
                    .then(if (dark) Modifier else Modifier.shadow(10.dp, sheet, ambientColor = SHADOW, spotColor = SHADOW))
                    .clip(sheet)
                    .background(Color.White)
                    .border(1.dp, LINE, sheet)
                    .padding(unit * 8),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
            ) {
                Icon(painterResource(R.drawable.ic_workspace_premium), null, Modifier.size(28.dp), tint = MARK)
                Text(
                    shown.ifEmpty { stringResource(R.string.settings_profile_name_preview) },
                    color = if (shown.isEmpty()) PLACEHOLDER else INK,
                    maxLines = 2,
                    textAlign = TextAlign.Center,
                    overflow = TextOverflow.Ellipsis,
                    style = nameStyle.copy(fontWeight = FontWeight.SemiBold),
                )
                Spacer(
                    Modifier
                        .fillMaxWidth(0.4f)
                        .height(4.dp)
                        .clip(RoundedCornerShape(50))
                        .background(LINE),
                )
            }
        }
        Text(
            stringResource(R.string.certificates_name_label),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
    }
}

private const val SHEET_RATIO = 297f / 210f
private val INK = Color(0xD9000000)
private val PLACEHOLDER = Color(0x99000000)
private val MARK = Color(0x66000000)
private val LINE = Color(0x1A000000)
private val SHADOW = Color(0x38000000)
