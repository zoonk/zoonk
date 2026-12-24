package com.zoonk.android.feature.story

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import com.zoonk.android.R
import com.zoonk.android.feature.catalog.courseLevelName
import com.zoonk.android.feature.certificates.CertificateKind
import com.zoonk.android.feature.certificates.naming
import com.zoonk.android.feature.certificates.words
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.OwnedCertificateFacts
import kotlinx.datetime.toJavaLocalDate

/** White paper with its own ink in dark mode too, as the real certificate is. */
@Composable
fun DrawnCertificate(
    facts: OwnedCertificateFacts,
    modifier: Modifier = Modifier,
) {
    val name = facts.naming
    val date = formatDate(facts.completedOn.toJavaLocalDate(), currentLocale(), DateStyle.LongYear)
    val title = name.words()
    val label = listOfNotNull(stringResource(R.string.story_certificate_kind), facts.recipientName, title, date).joinToString(". ")
    val shape = RoundedCornerShape(ZoonkRadius.md)

    BoxWithConstraints(
        modifier
            .aspectRatio(SHEET_RATIO)
            .clip(shape)
            .background(Color.White)
            .border(1.dp, LINE, shape)
            .clearAndSetSemantics { contentDescription = label },
    ) {
        val unit = maxWidth / 100
        val density = LocalDensity.current
        val sp = { share: Float -> with(density) { (unit * share).toSp() } }
        Column(
            Modifier
                .fillMaxSize()
                .padding(unit * 3)
                .border(1.dp, LINE, RoundedCornerShape(unit * 1.5f))
                .padding(horizontal = unit * 6),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Icon(painterResource(R.drawable.ic_workspace_premium), null, Modifier.size(unit * 10), tint = MARK)
            Text(
                stringResource(R.string.story_certificate_kind),
                Modifier.padding(top = unit * 2.5f),
                color = MUTED,
                style = TextStyle(fontSize = sp(3.2f), fontWeight = FontWeight.Medium, lineHeight = sp(3.2f)),
            )
            facts.recipientName?.let {
                Text(
                    it,
                    Modifier.padding(top = unit * 2),
                    color = INK,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    textAlign = TextAlign.Center,
                    style =
                        TextStyle(
                            fontSize = sp(7.5f),
                            fontWeight = FontWeight.SemiBold,
                            letterSpacing = (-0.03f).em,
                            lineHeight = sp(8.6f),
                        ),
                )
            }
            Text(
                title,
                Modifier.padding(top = unit * 1.5f),
                color = INK,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                textAlign = TextAlign.Center,
                style = TextStyle(fontSize = sp(4.4f), fontWeight = FontWeight.Medium, lineHeight = sp(5.4f)),
            )
            Text(
                date,
                Modifier.padding(top = unit * 3.5f),
                color = MUTED,
                style = TextStyle(fontSize = sp(3.2f), fontFamily = FontFamily.Monospace, lineHeight = sp(3.2f)).withTabularFigures(),
            )
        }
    }
}

/** The sheet says whose it is and what it certifies, so the screen's title says only what finished. */
@Composable
internal fun certificateTitle(facts: OwnedCertificateFacts): String {
    val name = facts.naming
    return when {
        name.kind == CertificateKind.LanguageLevel -> {
            stringResource(R.string.certificates_level_complete, name.level.orEmpty())
        }

        else -> {
            name.courseLevel?.let { courseLevelName(it) }?.let { stringResource(R.string.certificates_level_complete, it) }
                ?: stringResource(R.string.certificates_course_complete)
        }
    }
}

private const val SHEET_RATIO = 297f / 210f
private val INK = Color(0xFF121214)
private val MUTED = Color(0xFF64646B)
private val MARK = Color(0xFF4B95E5)
private val LINE = Color(0x21000000)
