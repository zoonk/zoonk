package com.zoonk.schools.enter

import androidx.activity.compose.BackHandler
import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.dividedRows
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.schools.R
import com.zoonk.schools.api.models.FindClassOutput
import com.zoonk.schools.data.FamilyProof
import com.zoonk.schools.ui.CodeBoxes
import com.zoonk.schools.ui.CodeKind
import com.zoonk.schools.ui.ShownSchool
import com.zoonk.schools.ui.StepPage
import com.zoonk.schools.ui.cursorHere
import com.zoonk.android.R as ZoonkR

/** The way in, whoever it is. [onLeave] closes it over an app somebody is signed in to; null when there's nothing behind it. */
@Composable
fun EnterScreen(
    model: EnterViewModel,
    onLeave: (() -> Unit)?,
) {
    val back = model.backTo
    val leave: (() -> Unit)? =
        when {
            onLeave != null && back is EnterStep.Email -> onLeave
            onLeave != null && back is EnterStep.ClassCode -> onLeave
            back != null -> ({ model.go(back) })
            else -> onLeave
        }
    BackHandler(enabled = leave != null) { leave?.invoke() }
    LaunchedEffect(model) { snapshotFlow { model.code.text.toString() }.collect { model.typed() } }

    when (val step = model.step) {
        EnterStep.Email -> {
            EmailStep(model, leave)
        }

        is EnterStep.EmailCode -> {
            EmailCodeStep(model, step, leave)
        }

        EnterStep.ClassCode -> {
            ClassCodeStep(model, leave)
        }

        EnterStep.Number -> {
            WithClass(model) { NumberStep(model, it, leave) }
        }

        is EnterStep.Pictures -> {
            WithClass(model) {
                PictureStep(
                    step.number,
                    it.name,
                    model.tappedCount,
                    model.problem,
                    model.isBusy,
                    onBack = { leave?.invoke() },
                    onTap = model::tapPicture,
                )
            }
        }

        is EnterStep.CardCode -> {
            WithClass(model) { CardCodeStep(model, it, leave) }
        }

        EnterStep.Camera -> {
            CameraStep(model, leave)
        }

        is EnterStep.Card -> {
            CardStep(model, leave)
        }

        EnterStep.Device -> {
            DeviceStep(model, leave)
        }

        is EnterStep.AskTeacher -> {
            AskTeacher(step.schoolLeft, leave)
        }

        EnterStep.FamilyAddress -> {
            FamilyAddressStep(model, leave)
        }

        is EnterStep.Family -> {
            FamilyStep(model, step, leave, onStay = onLeave ?: {})
        }
    }
}

/** The class this device shows, once it's read. */
@Composable
private fun WithClass(
    model: EnterViewModel,
    content: @Composable (FindClassOutput) -> Unit,
) {
    val shown = model.classes?.firstOrNull()
    when {
        shown != null -> content(shown)
        model.classesFailed -> StepPage(title = null, onBack = null) { LoadFailedMessage(onRetry = model::loadClasses) }
        else -> PageLoading()
    }
}

private val FindClassOutput.shownSchool get() = ShownSchool(school.name, school.color, school.crestUrl)

@Composable
private fun EmailStep(
    model: EnterViewModel,
    onBack: (() -> Unit)?,
) {
    val problem = model.problem?.let { emailProblem(it) }
    StepPage(title = null, onBack = onBack, gap = 20.dp) {
        Icon(
            painterResource(R.drawable.ic_school_mark),
            contentDescription = null,
            Modifier.align(Alignment.CenterHorizontally).size(48.dp),
            tint = MaterialTheme.colorScheme.onSurface,
        )
        StepTitle(
            stringResource(ZoonkR.string.account_sign_in_title),
            Modifier.pageTitle().align(Alignment.CenterHorizontally),
            textAlign = TextAlign.Center,
        )
        OutlinedTextField(
            state = model.email,
            modifier =
                Modifier.fillMaxWidth().semantics {
                    contentType = ContentType.EmailAddress
                    if (problem != null) error(problem)
                },
            label = stringResource(ZoonkR.string.account_email),
            placeholder = { Text(stringResource(ZoonkR.string.account_email_placeholder)) },
            isError = problem != null,
            lineLimits = TextFieldLineLimits.SingleLine,
            readOnly = model.isBusy,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, autoCorrectEnabled = false, imeAction = ImeAction.Go),
            onKeyboardAction = { model.sendEmailCode() },
        )
        problem?.let { ProblemLine(it) }
        Button(onClick = model::sendEmailCode, modifier = Modifier.fillMaxWidth(), busy = model.isBusy) {
            Text(stringResource(ZoonkR.string.account_continue))
        }
        Ways {
            WayRow(ZoonkR.drawable.ic_key, stringResource(R.string.school_enter_student)) { model.go(model.studentStart) }
            ListDivider()
            WayRow(ZoonkR.drawable.ic_group, stringResource(R.string.school_enter_family)) { model.go(EnterStep.FamilyAddress) }
        }
    }
}

/** For a family with no message at hand. Whether a school has what they type is never said. */
@Composable
private fun FamilyAddressStep(
    model: EnterViewModel,
    onBack: (() -> Unit)?,
) {
    // As it was when they came: what they're answering never changes under them.
    val takesPhones = rememberSaveable { model.takesPhones }
    val title = stringResource(if (takesPhones) R.string.school_enter_address_title else R.string.school_enter_email_title)
    val problem =
        if (model.problem == EnterProblem.Unreadable && !takesPhones) {
            stringResource(R.string.school_enter_email_unreadable)
        } else {
            codeProblem(model.problem)
        }
    StepPage(
        title = title,
        onBack = onBack,
        bar = {
            TaskActions { main ->
                Button(
                    onClick = model::sendCodeToAddress,
                    modifier = main,
                    enabled = model.address.text.isNotBlank(),
                    busy = model.isBusy,
                ) { Text(stringResource(R.string.school_enter_send_code)) }
            }
        },
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            OutlinedTextField(
                state = model.address,
                modifier =
                    Modifier.fillMaxWidth().cursorHere().semantics {
                        contentType = if (takesPhones) ContentType.EmailAddress + ContentType.PhoneNumber else ContentType.EmailAddress
                        if (problem != null) error(problem)
                    },
                label = stringResource(if (takesPhones) R.string.school_enter_address else ZoonkR.string.account_email),
                isError = problem != null,
                lineLimits = TextFieldLineLimits.SingleLine,
                readOnly = model.isBusy,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, autoCorrectEnabled = false, imeAction = ImeAction.Go),
                onKeyboardAction = { model.sendCodeToAddress() },
            )
            problem?.let { ProblemLine(it) }
        }
    }
}

@Composable
private fun EmailCodeStep(
    model: EnterViewModel,
    step: EnterStep.EmailCode,
    onBack: (() -> Unit)?,
) {
    StepPage(title = stringResource(R.string.school_enter_code_sent, step.email), onBack = onBack) {
        CodeOf(
            model,
            CodeKind.Digits,
            stringResource(R.string.school_enter_confirm_code),
            codeProblem(model.problem),
            model::checkEmailCode,
        )
        TextButton(onClick = model::sendEmailCodeAgain, enabled = !model.isBusy, edge = ButtonEdge.Start) {
            Text(stringResource(R.string.school_enter_send_new_code))
        }
    }
}

/** What's on the board. It opens the class's numbers, and nobody's name. */
@Composable
private fun ClassCodeStep(
    model: EnterViewModel,
    onBack: (() -> Unit)?,
) {
    val problem =
        model.problem?.let {
            stringResource(if (it == EnterProblem.Wrong) R.string.school_enter_class_code_wrong else R.string.school_enter_failed)
        }
    StepPage(title = stringResource(R.string.school_enter_class_code_title), onBack = onBack) {
        CodeOf(model, CodeKind.Letters, stringResource(R.string.school_enter_class_code), problem, model::findClass)
        Ways {
            WayRow(R.drawable.ic_qr_code_scanner, stringResource(R.string.school_enter_use_card)) { model.go(EnterStep.Camera) }
            ListDivider()
            WayRow(ZoonkR.drawable.ic_login, stringResource(R.string.school_enter_not_student)) { model.go(EnterStep.Email) }
        }
    }
}

/** The class as numbers, big enough for a small finger. A tablet several classes share shows each. */
@Composable
private fun NumberStep(
    model: EnterViewModel,
    group: FindClassOutput,
    onBack: (() -> Unit)?,
) {
    StepPage(
        title = stringResource(R.string.school_enter_number_title),
        onBack = onBack,
        school = group.shownSchool,
        width = 720.dp,
        gap = 20.dp,
    ) {
        val classes = model.classes.orEmpty()
        if (classes.size > 1) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                // Each stays where it was, whichever is shown.
                classes.sortedBy { it.name }.forEach { one -> ClassPill(one.name, one.code == group.code) { model.pickClass(one) } }
            }
        } else {
            Text(group.name, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.titleMedium)
        }
        TapTiles(
            items = group.numbers,
            columns = tilesOf(72.dp),
            corner = 16.dp,
            label = { it.number.toString() },
            enabled = true,
            onTap = { picked, _ -> model.pickNumber(picked) },
        ) { Text(it.number.toString(), style = MaterialTheme.typography.headlineSmall.withTabularFigures()) }
        Ways {
            WayRow(R.drawable.ic_qr_code_scanner, stringResource(R.string.school_enter_use_card)) { model.go(EnterStep.Camera) }
            ListDivider()
            WayRow(ZoonkR.drawable.ic_add, stringResource(R.string.school_enter_another_class)) { model.go(EnterStep.ClassCode) }
            ListDivider()
            WayRow(ZoonkR.drawable.ic_login, stringResource(R.string.school_enter_not_student)) { model.go(EnterStep.Email) }
        }
    }
}

@Composable
private fun ClassPill(
    name: String,
    isShown: Boolean,
    onPick: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    Box(
        Modifier
            .clip(CircleShape)
            .background(if (isShown) colors.onSurface else tileColor)
            .clickable(role = Role.Tab, onClick = onPick)
            .semantics { selected = isShown }
            .defaultMinSize(minHeight = 48.dp, minWidth = 56.dp)
            .padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center,
    ) { Text(name, color = if (isShown) colors.surface else colors.onSurface, style = MaterialTheme.typography.titleSmall) }
}

/** An older student without a camera types what's printed under their name. */
@Composable
private fun CardCodeStep(
    model: EnterViewModel,
    group: FindClassOutput,
    onBack: (() -> Unit)?,
) {
    StepPage(title = stringResource(R.string.school_enter_card_code_title), onBack = onBack, school = group.shownSchool) {
        CodeOf(model, CodeKind.Letters, stringResource(R.string.school_enter_card_code), codeProblem(model.problem), model::give)
    }
}

@Composable
private fun CameraStep(
    model: EnterViewModel,
    onBack: (() -> Unit)?,
) {
    StepPage(title = stringResource(R.string.school_enter_card_title), onBack = onBack) {
        CardCamera(onSquare = model::read)
        Ways {
            WayRow(ZoonkR.drawable.ic_key, stringResource(R.string.school_enter_use_class_code)) { model.go(EnterStep.ClassCode) }
            ListDivider()
            WayRow(ZoonkR.drawable.ic_login, stringResource(R.string.school_enter_not_student)) { model.go(EnterStep.Email) }
        }
    }
}

/** A card opens the app by itself. Whoever is signed in on this phone leaves first, and nobody by surprise. */
@Composable
private fun CardStep(
    model: EnterViewModel,
    onBack: (() -> Unit)?,
) {
    val people = model.peopleHere
    when {
        people.isNotEmpty() -> {
            StepPage(
                title = stringResource(R.string.school_enter_adult_here, formatList(people, currentLocale())),
                onBack = null,
                bar = {
                    TaskActions { main ->
                        OutlinedButton(onClick = { onBack?.invoke() }) { Text(stringResource(R.string.school_enter_stay)) }
                        Button(onClick = model::endEveryone, modifier = main) { Text(stringResource(R.string.school_log_out)) }
                    }
                },
            ) {}
        }

        model.problem != null -> {
            StepPage(title = stringResource(R.string.school_enter_failed), onBack = onBack) {
                Button(onClick = { model.go(model.step) }) { Text(stringResource(ZoonkR.string.load_failed_try_again)) }
            }
        }

        else -> {
            val opening = stringResource(R.string.school_enter_logging_in)
            PageLoading(Modifier.semantics { contentDescription = opening })
        }
    }
}

/** Asked once, of an older student on a device their class doesn't share yet. */
@Composable
private fun DeviceStep(
    model: EnterViewModel,
    onBack: (() -> Unit)?,
) {
    StepPage(title = stringResource(R.string.school_enter_device_title), onBack = onBack) {
        model.problem?.let { ProblemLine(stringResource(R.string.school_enter_failed)) }
        Ways {
            WayRow(
                ZoonkR.drawable.ic_mobile,
                stringResource(R.string.school_enter_device_mine),
                stringResource(R.string.school_enter_device_mine_detail),
                enabled = !model.isBusy,
            ) { model.sayDevice(isShared = false) }
            ListDivider()
            WayRow(
                ZoonkR.drawable.ic_school,
                stringResource(R.string.school_enter_device_school),
                stringResource(R.string.school_enter_device_school_detail),
                enabled = !model.isBusy,
            ) { model.sayDevice(isShared = true) }
        }
    }
}

/** Where a child goes when only their teacher can let them in. It never says how many tries there were, nor why a school left. */
@Composable
private fun AskTeacher(
    schoolLeft: Boolean,
    onBack: (() -> Unit)?,
) {
    StepPage(title = null, onBack = onBack) {
        Column(
            Modifier.fillMaxWidth().padding(top = 96.dp),
            Arrangement.spacedBy(24.dp),
            Alignment.CenterHorizontally,
        ) {
            val colors = MaterialTheme.colorScheme
            Box(Modifier.size(128.dp).background(colors.surfaceContainerHigh, CircleShape), contentAlignment = Alignment.Center) {
                Icon(painterResource(ZoonkR.drawable.ic_back_hand), null, Modifier.size(64.dp), tint = colors.onSurface)
            }
            StepTitle(
                stringResource(if (schoolLeft) R.string.school_enter_school_left else R.string.school_enter_hand_up),
                Modifier.pageTitle(),
                textAlign = TextAlign.Center,
            )
        }
    }
}

/**
 * Everything beyond the one message a link opens asks for a code, sent to the phone or address that message went to: whoever it
 * was forwarded to stays at the message.
 */
@Composable
private fun FamilyStep(
    model: EnterViewModel,
    step: EnterStep.Family,
    onBack: (() -> Unit)?,
    onStay: () -> Unit,
) {
    val account = model.accountHere
    val problem = model.problem
    val sentTo = step.sentTo
    when {
        account != null -> {
            AccountHereStep(model, account, onBack, onStay)
        }

        sentTo != null && problem != EnterProblem.Gone && problem != EnterProblem.TooMany -> {
            val isTyped = step.proof is FamilyProof.Address
            StepPage(
                title =
                    if (isTyped) {
                        stringResource(R.string.school_enter_code_title)
                    } else {
                        stringResource(R.string.school_enter_code_sent, sentTo)
                    },
                onBack = onBack,
            ) {
                if (isTyped) {
                    Text(stringResource(R.string.school_enter_code_if_known, sentTo), style = MaterialTheme.typography.bodyLarge)
                }
                CodeOf(model, CodeKind.Digits, stringResource(R.string.school_enter_code), codeProblem(problem), model::checkFamilyCode)
                TextButton(onClick = model::sendFamilyCode, enabled = !model.isBusy, edge = ButtonEdge.Start) {
                    Text(stringResource(R.string.school_enter_send_new_code))
                }
            }
        }

        else -> {
            StepPage(
                title =
                    stringResource(
                        if (step.proof is FamilyProof.Address) R.string.school_enter_code_title else R.string.school_enter_family_title,
                    ),
                onBack = onBack,
                bar =
                    if (problem == EnterProblem.TooMany) {
                        null
                    } else {
                        {
                            TaskActions { main ->
                                // A link that opens nothing leads to the way in that needs none.
                                val send = {
                                    if (problem ==
                                        EnterProblem.LinkGone
                                    ) {
                                        model.go(EnterStep.FamilyAddress)
                                    } else {
                                        model.sendFamilyCode()
                                    }
                                }
                                Button(onClick = send, modifier = main, busy = model.isBusy) {
                                    Text(stringResource(R.string.school_enter_send_code))
                                }
                            }
                        }
                    },
            ) { codeProblem(problem)?.let { ProblemLine(it) } }
        }
    }
}

/** Whose account gets the children, or why this one can't. */
@Composable
private fun AccountHereStep(
    model: EnterViewModel,
    account: AccountHere,
    onBack: (() -> Unit)?,
    onStay: () -> Unit,
) = StepPage(
    title = stringResource(if (account.isOther) R.string.school_enter_here_as else R.string.school_enter_are_you, account.name),
    onBack = onBack,
    bar = {
        TaskActions { main ->
            OutlinedButton(onClick = if (account.isOther) onStay else model::openWithoutAccount, enabled = !model.isBusy) {
                Text(stringResource(if (account.isOther) R.string.school_enter_stay else R.string.school_enter_not_me))
            }
            Button(
                onClick = if (account.isOther) model::openWithoutAccount else model::joinAccount,
                modifier = main,
                busy = model.isBusy,
            ) { Text(stringResource(if (account.isOther) R.string.school_enter_log_out_and_open else R.string.school_enter_yes)) }
        }
    },
) {
    if (account.isOther) Text(stringResource(R.string.school_enter_other_page), style = MaterialTheme.typography.bodyLarge)
    codeProblem(model.problem)?.let { ProblemLine(it) }
}

@Composable
private fun CodeOf(
    model: EnterViewModel,
    kind: CodeKind,
    label: String,
    problem: String?,
    onFull: (String) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        CodeBoxes(model.code, kind, label, onFull, problem = problem, busy = model.isBusy)
        // Its room is there before it is, so nothing under it moves.
        Box(Modifier.heightIn(min = 20.dp)) { problem?.let { ProblemLine(it) } }
    }
}

@Composable
private fun ProblemLine(words: String) {
    Text(
        words,
        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
    )
}

@Composable
private fun Ways(rows: @Composable () -> Unit) {
    Column(Modifier.bleed(16.dp).dividedRows()) { rows() }
}

@Composable
private fun WayRow(
    @DrawableRes icon: Int,
    words: String,
    detail: String? = null,
    enabled: Boolean = true,
    onOpen: () -> Unit,
) {
    ListRow(
        headline = { Text(words) },
        onClick = onOpen,
        enabled = enabled,
        leading = { MarkIcon(icon, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
        supporting = listRowDescription(detail),
    )
}

@Composable
internal fun codeProblem(problem: EnterProblem?): String? =
    problem?.let {
        stringResource(
            when (it) {
                EnterProblem.Wrong -> R.string.school_enter_code_wrong
                EnterProblem.Gone -> R.string.school_enter_code_gone
                EnterProblem.TooMany -> R.string.school_enter_too_many
                EnterProblem.LinkGone -> R.string.school_enter_link_gone
                EnterProblem.Unreadable -> R.string.school_enter_address_unreadable
                EnterProblem.CantReach -> R.string.school_enter_address_cant_reach
                EnterProblem.SlowDown -> ZoonkR.string.account_failure_rate_limited
                else -> R.string.school_enter_failed
            },
        )
    }

@Composable
private fun emailProblem(problem: EnterProblem): String =
    stringResource(
        when (problem) {
            EnterProblem.InvalidEmail -> ZoonkR.string.account_failure_invalid_email
            EnterProblem.DisposableEmail -> ZoonkR.string.account_failure_disposable_email
            EnterProblem.SlowDown, EnterProblem.TooMany -> ZoonkR.string.account_failure_rate_limited
            else -> R.string.school_enter_failed
        },
    )
