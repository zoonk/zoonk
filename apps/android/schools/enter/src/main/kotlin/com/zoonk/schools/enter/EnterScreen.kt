package com.zoonk.schools.enter

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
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
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.error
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
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.dividedRows
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.schools.R
import com.zoonk.schools.api.models.FindClassOutput
import com.zoonk.schools.data.FamilyProof
import com.zoonk.schools.data.StudentsSchool
import com.zoonk.schools.ui.ClassCircle
import com.zoonk.schools.ui.CodeEntry
import com.zoonk.schools.ui.CodeKind
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.ProblemLine
import com.zoonk.schools.ui.QuestionPage
import com.zoonk.schools.ui.SchoolCrest
import com.zoonk.schools.ui.ShownSchool
import com.zoonk.schools.ui.StepPage
import com.zoonk.schools.ui.cursorHere
import com.zoonk.schools.ui.rememberOpenSchoolPage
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

        EnterStep.StudentAddress -> {
            StudentAddressStep(model, leave)
        }

        is EnterStep.StudentCode -> {
            StudentCodeStep(model, step, leave)
        }

        is EnterStep.PickSchool -> {
            PickSchoolStep(model, step.schools, leave)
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
        val openSchool = rememberOpenSchoolPage()
        Doors {
            Door(stringResource(R.string.school_enter_student), PictureKind.LoginCode) { model.go(model.studentStart) }
            Door(stringResource(R.string.school_enter_family), PictureKind.Home) { model.go(EnterStep.FamilyAddress) }
        }
        TextButton(onClick = { openSchool("join") }, modifier = Modifier.align(Alignment.CenterHorizontally)) {
            Text(stringResource(R.string.school_enter_invitation))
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
    AddressStep(
        title = title,
        kind = PictureKind.Home,
        field = model.address,
        label = stringResource(if (takesPhones) R.string.school_enter_address else ZoonkR.string.account_email),
        fills = if (takesPhones) ContentType.EmailAddress + ContentType.PhoneNumber else ContentType.EmailAddress,
        problem = problem,
        isBusy = model.isBusy,
        onSend = model::sendCodeToAddress,
        onBack = onBack,
    )
}

/** An older student's own email. Whether a school has it is never said. */
@Composable
private fun StudentAddressStep(
    model: EnterViewModel,
    onBack: (() -> Unit)?,
) = AddressStep(
    title = stringResource(R.string.school_enter_student_email_title),
    kind = PictureKind.Message,
    field = model.studentEmail,
    label = stringResource(ZoonkR.string.account_email),
    fills = ContentType.EmailAddress,
    problem =
        if (model.problem == EnterProblem.Unreadable) {
            stringResource(R.string.school_enter_email_unreadable)
        } else {
            codeProblem(model.problem)
        },
    isBusy = model.isBusy,
    otherWays = { OtherWays(model, email = false, code = true) },
    onSend = model::sendStudentCode,
    onBack = onBack,
)

/** What a school wrote for somebody, and a code sent there. */
@Composable
private fun AddressStep(
    title: String,
    kind: PictureKind,
    field: TextFieldState,
    label: String,
    fills: ContentType,
    problem: String?,
    isBusy: Boolean,
    otherWays: @Composable () -> Unit = {},
    onSend: () -> Unit,
    onBack: (() -> Unit)?,
) = QuestionPage(
    title = title,
    kind = kind,
    onBack = onBack,
    bar = {
        TaskActions { main ->
            Button(onClick = onSend, modifier = main, enabled = field.text.isNotBlank(), busy = isBusy) {
                Text(stringResource(R.string.school_enter_send_code))
            }
        }
    },
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        OutlinedTextField(
            state = field,
            modifier =
                Modifier.fillMaxWidth().cursorHere().semantics {
                    contentType = fills
                    if (problem != null) error(problem)
                },
            label = label,
            isError = problem != null,
            lineLimits = TextFieldLineLimits.SingleLine,
            readOnly = isBusy,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, autoCorrectEnabled = false, imeAction = ImeAction.Go),
            onKeyboardAction = { onSend() },
        )
        problem?.let { ProblemLine(it) }
    }
    otherWays()
}

@Composable
private fun EmailCodeStep(
    model: EnterViewModel,
    step: EnterStep.EmailCode,
    onBack: (() -> Unit)?,
) {
    QuestionPage(kind = PictureKind.Message, title = stringResource(R.string.school_enter_code_sent, step.email), onBack = onBack) {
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
    QuestionPage(kind = PictureKind.LoginCode, title = stringResource(R.string.school_enter_class_code_title), onBack = onBack) {
        CodeOf(model, CodeKind.Letters, stringResource(R.string.school_enter_class_code), problem, model::findClass)
        OtherWays(model)
    }
}

@Composable
private fun OtherWays(
    model: EnterViewModel,
    email: Boolean = true,
    card: Boolean = true,
    code: Boolean = false,
    group: FindClassOutput? = null,
) {
    Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
        Doors {
            if (email && group?.hasEmails != false) EmailDoor(model)
            if (card) Door(stringResource(R.string.school_enter_use_card), PictureKind.LoginCard) { model.go(EnterStep.Camera) }
            if (code || group != null) {
                val title = if (group == null) R.string.school_enter_use_class_code else R.string.school_enter_another_class
                Door(stringResource(title), PictureKind.LoginCode) { model.go(EnterStep.ClassCode) }
            }
            if (email && group?.hasEmails == false) EmailDoor(model)
        }
        TextButton(onClick = { model.go(EnterStep.Email) }) { Text(stringResource(R.string.school_enter_not_student)) }
    }
}

@Composable
private fun EmailDoor(model: EnterViewModel) {
    Door(stringResource(R.string.school_enter_use_email), PictureKind.Message) { model.go(EnterStep.StudentAddress) }
}

/** The class as numbers, big enough for a small finger. A tablet several classes share shows each. */
@Composable
private fun NumberStep(
    model: EnterViewModel,
    group: FindClassOutput,
    onBack: (() -> Unit)?,
) {
    QuestionPage(
        title = stringResource(R.string.school_enter_number_title),
        onBack = onBack,
        line = group.school.name,
        art =
            if (model.classes.orEmpty().size == 1) {
                { ClassCircle(group.name, size = 72.dp) }
            } else {
                null
            },
        wide = true,
    ) {
        val classes = model.classes.orEmpty()
        if (classes.size > 1) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                // Each stays where it was, whichever is shown.
                classes.sortedBy { it.name }.forEach { one -> ClassPill(one.name, one.code == group.code) { model.pickClass(one) } }
            }
        }
        TapTiles(
            items = group.numbers,
            columns = tilesOf(60.dp * LocalDensity.current.fontScale.coerceAtLeast(1f)),
            corner = null,
            label = { it.number.toString() },
            enabled = true,
            onTap = { picked, _ -> model.pickNumber(picked) },
        ) { Text(it.number.toString(), style = MaterialTheme.typography.headlineSmall.withTabularFigures()) }
        OtherWays(model, group = group)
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
    QuestionPage(
        title = stringResource(R.string.school_enter_card_code_title),
        onBack = onBack,
        kind = PictureKind.LoginCard,
        line = group.school.name,
    ) {
        CodeOf(model, CodeKind.Letters, stringResource(R.string.school_enter_card_code), codeProblem(model.problem), model::give)
    }
}

@Composable
private fun CameraStep(
    model: EnterViewModel,
    onBack: (() -> Unit)?,
) {
    QuestionPage(kind = PictureKind.LoginCard, title = stringResource(R.string.school_enter_card_title), onBack = onBack) {
        CardCamera(onSquare = model::read)
        OtherWays(model, card = false, code = true)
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
            QuestionPage(
                kind = PictureKind.LoginCard,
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
            QuestionPage(kind = PictureKind.LoginCard, title = stringResource(R.string.school_enter_failed), onBack = onBack) {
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
    QuestionPage(title = stringResource(R.string.school_enter_device_title), onBack = onBack) {
        model.problem?.let { ProblemLine(stringResource(R.string.school_enter_failed)) }
        Doors {
            Door(
                stringResource(R.string.school_enter_device_mine),
                PictureKind.Laptop,
                line = stringResource(R.string.school_enter_device_mine_detail),
            ) { if (!model.isBusy) model.sayDevice(isShared = false) }
            Door(
                stringResource(R.string.school_enter_device_school),
                PictureKind.School,
                line = stringResource(R.string.school_enter_device_school_detail),
            ) { if (!model.isBusy) model.sayDevice(isShared = true) }
        }
    }
}

/** Where a child goes when only their teacher can let them in. It never says how many tries there were, nor why a school left. */
@Composable
private fun AskTeacher(
    schoolLeft: Boolean,
    onBack: (() -> Unit)?,
) {
    QuestionPage(
        title = stringResource(if (schoolLeft) R.string.school_enter_school_left else R.string.school_enter_hand_up),
        onBack = onBack,
        kind = PictureKind.AskAdult,
    ) {}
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
            if (step.proof is FamilyProof.Address) {
                TypedCodeStep(model, sentTo, onBack, model::checkFamilyCode, model::sendFamilyCode)
            } else {
                QuestionPage(kind = PictureKind.Message, title = stringResource(R.string.school_enter_code_sent, sentTo), onBack = onBack) {
                    CodeWithAnother(model, model::checkFamilyCode, model::sendFamilyCode)
                }
            }
        }

        else -> {
            QuestionPage(
                kind = PictureKind.Home,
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

/** The code sent to an address somebody typed, which is never said to be anybody's. */
@Composable
private fun TypedCodeStep(
    model: EnterViewModel,
    address: String,
    onBack: (() -> Unit)?,
    onTyped: (String) -> Unit,
    onAgain: () -> Unit,
) = QuestionPage(kind = PictureKind.Message, title = stringResource(R.string.school_enter_code_title), onBack = onBack) {
    Text(stringResource(R.string.school_enter_code_if_known, address), style = MaterialTheme.typography.bodyLarge)
    CodeWithAnother(model, onTyped, onAgain)
}

@Composable
private fun CodeWithAnother(
    model: EnterViewModel,
    onTyped: (String) -> Unit,
    onAgain: () -> Unit,
) {
    CodeOf(model, CodeKind.Digits, stringResource(R.string.school_enter_code), codeProblem(model.problem), onTyped)
    TextButton(onClick = onAgain, enabled = !model.isBusy, edge = ButtonEdge.Start) {
        Text(stringResource(R.string.school_enter_send_new_code))
    }
}

@Composable
private fun StudentCodeStep(
    model: EnterViewModel,
    step: EnterStep.StudentCode,
    onBack: (() -> Unit)?,
) {
    val problem = model.problem
    if (problem != EnterProblem.Gone && problem != EnterProblem.TooMany) {
        TypedCodeStep(model, step.email.address, onBack, model::checkStudentCode, model::sendStudentCodeAgain)
        return
    }
    QuestionPage(
        kind = PictureKind.Message,
        title = stringResource(R.string.school_enter_code_title),
        onBack = onBack,
        bar =
            if (problem == EnterProblem.TooMany) {
                null
            } else {
                {
                    TaskActions { main ->
                        Button(onClick = model::sendStudentCodeAgain, modifier = main, busy = model.isBusy) {
                            Text(stringResource(R.string.school_enter_send_code))
                        }
                    }
                }
            },
    ) { codeProblem(problem)?.let { ProblemLine(it) } }
}

/** For somebody who studies at more than one, once their code was right. */
@Composable
private fun PickSchoolStep(
    model: EnterViewModel,
    schools: List<StudentsSchool>,
    onBack: (() -> Unit)?,
) {
    QuestionPage(title = stringResource(R.string.school_enter_pick_school), onBack = onBack) {
        model.problem?.let { ProblemLine(stringResource(R.string.school_enter_failed)) }
        Ways {
            schools.forEachIndexed { at, one ->
                if (at > 0) ListDivider()
                ListRow(
                    headline = { Text(one.name) },
                    onClick = { model.pickSchool(one.id) },
                    enabled = !model.isBusy,
                    leading = { SchoolCrest(ShownSchool(one.name, one.color, one.crestUrl)) },
                )
            }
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
) = QuestionPage(
    kind = PictureKind.Home,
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
) = CodeEntry(model.code, kind, label, problem, model.isBusy, onFull)

@Composable
private fun Ways(rows: @Composable () -> Unit) {
    Column(Modifier.bleed(16.dp).dividedRows()) { rows() }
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
