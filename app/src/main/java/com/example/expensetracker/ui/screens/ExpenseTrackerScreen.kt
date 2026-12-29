package com.example.expensetracker.ui.screens

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Backspace
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.expensetracker.data.model.ExpenseTransaction
import com.example.expensetracker.data.model.PaymentMethod
import com.example.expensetracker.data.model.TransactionSource
import com.example.expensetracker.data.model.TransactionType
import com.example.expensetracker.domain.model.DaySpend
import com.example.expensetracker.domain.model.ExpenseSummary
import com.example.expensetracker.domain.model.MethodSpend
import com.example.expensetracker.domain.model.MonthlySpend
import com.example.expensetracker.ui.formatCurrency
import com.example.expensetracker.ui.formatDayLong
import com.example.expensetracker.ui.formatMonth
import com.example.expensetracker.ui.formatMonthShort
import com.example.expensetracker.ui.theme.color
import java.math.BigDecimal
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.YearMonth
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Payload emitted when the user saves a manual transaction. */
data class NewTransaction(
    val title: String,
    val summary: String,
    val amount: BigDecimal,
    val timestampMillis: Long,
    val method: PaymentMethod,
    val type: TransactionType,
)

private enum class HomeTab(val label: String, val icon: ImageVector) {
    OVERVIEW("Overview", Icons.Filled.Home),
    MONTHLY("Calendar", Icons.Filled.CalendarMonth),
}

@Composable
fun ExpenseTrackerScreen(
    state: com.example.expensetracker.ui.viewmodel.ExpenseUiState,
    onRequestPermission: () -> Unit,
    onRefresh: () -> Unit,
    onSelectMonth: (YearMonth) -> Unit,
    onAddTransaction: (NewTransaction) -> Unit,
    onDeleteManualTransaction: (Long) -> Unit,
) {
    var selectedTab by remember { mutableStateOf(HomeTab.OVERVIEW) }
    var showAddDialog by remember { mutableStateOf(false) }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        floatingActionButton = {
            if (state.hasSmsPermission && selectedTab == HomeTab.MONTHLY) {
                FloatingActionButton(onClick = { showAddDialog = true }) {
                    Icon(Icons.Filled.Add, contentDescription = "Add transaction")
                }
            }
        },
        bottomBar = {
            if (state.hasSmsPermission) {
                NavigationBar {
                    HomeTab.entries.forEach { tab ->
                        NavigationBarItem(
                            selected = selectedTab == tab,
                            onClick = { selectedTab = tab },
                            icon = { Icon(tab.icon, contentDescription = tab.label) },
                            label = { Text(tab.label) },
                        )
                    }
                }
            }
        },
    ) { innerPadding ->
        if (!state.hasSmsPermission) {
            PermissionPrompt(
                modifier = Modifier.fillMaxSize().padding(innerPadding),
                onRequestPermission = onRequestPermission,
                errorMessage = state.errorMessage,
            )
            return@Scaffold
        }

        when (selectedTab) {
            HomeTab.OVERVIEW -> OverviewTab(
                modifier = Modifier.fillMaxSize().padding(innerPadding),
                state = state,
                onRefresh = onRefresh,
                onSelectMonth = onSelectMonth,
                onDeleteManualTransaction = onDeleteManualTransaction,
            )

            HomeTab.MONTHLY -> MonthlyTab(
                modifier = Modifier.fillMaxSize().padding(innerPadding),
                state = state,
                onSelectMonth = onSelectMonth,
                onDeleteManualTransaction = onDeleteManualTransaction,
            )
        }
    }

    if (showAddDialog) {
        AddTransactionDialog(
            initialDate = LocalDate.now(),
            onDismiss = { showAddDialog = false },
            onSave = {
                onAddTransaction(it)
                showAddDialog = false
            },
        )
    }
}

@Composable
private fun OverviewTab(
    modifier: Modifier = Modifier,
    state: com.example.expensetracker.ui.viewmodel.ExpenseUiState,
    onRefresh: () -> Unit,
    onSelectMonth: (YearMonth) -> Unit,
    onDeleteManualTransaction: (Long) -> Unit,
) {
    val summary = state.summary
    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        item { Header(isLoading = state.isLoading, onRefresh = onRefresh) }

        state.errorMessage?.let { message ->
            item { ErrorBanner(message) }
        }

        item {
            MonthHeroCard(
                summary = summary,
                onPrev = { onSelectMonth(summary.selectedMonth.minusMonths(1)) },
                onNext = { onSelectMonth(summary.selectedMonth.plusMonths(1)) },
            )
        }

        item { YearAndAllTimeRow(summary) }

        if (summary.selectedMonthMethodSpends.isNotEmpty()) {
            item { SectionTitle("Spending by method") }
            item { MethodBreakdownCard(summary.selectedMonthMethodSpends, summary.selectedMonthTotal) }
        }

        if (summary.monthlySpends.isNotEmpty()) {
            item { SectionTitle("Month-wise spend") }
            item {
                MonthListCard(
                    months = summary.monthlySpends,
                    selectedMonth = summary.selectedMonth,
                    onSelectMonth = onSelectMonth,
                )
            }
        }

        item {
            SectionTitle("Transactions · ${formatMonthShort(summary.selectedMonth)} (${summary.selectedMonthTransactions.size})")
        }

        if (summary.selectedMonthTransactions.isEmpty()) {
            item { EmptyState(state.isLoading) }
        } else {
            items(summary.selectedMonthTransactions) { txn ->
                TransactionRow(txn, onDeleteManualTransaction = onDeleteManualTransaction)
            }
        }
    }
}

@Composable
private fun MonthlyTab(
    modifier: Modifier = Modifier,
    state: com.example.expensetracker.ui.viewmodel.ExpenseUiState,
    onSelectMonth: (YearMonth) -> Unit,
    onDeleteManualTransaction: (Long) -> Unit,
) {
    val summary = state.summary

    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        item {
            MonthArrowSelector(
                selectedMonth = summary.selectedMonth,
                onSelectMonth = onSelectMonth,
            )
        }

        item {
            MonthTotalCard(
                month = summary.selectedMonth,
                income = summary.selectedMonthIncome,
                expense = summary.selectedMonthExpense,
                net = summary.selectedMonthNet,
            )
        }

        item {
            SectionTitle2(
                text = "Day-wise expense",
                modifier = Modifier.padding(horizontal = 16.dp),
            )
        }

        if (summary.selectedMonthDays.isEmpty()) {
            item {
                Box(modifier = Modifier.padding(horizontal = 16.dp)) {
                    EmptyState(state.isLoading)
                }
            }
        } else {
            items(summary.selectedMonthDays) { day ->
                Box(modifier = Modifier.padding(horizontal = 16.dp)) {
                    DaySection(day, onDeleteManualTransaction = onDeleteManualTransaction)
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AddTransactionDialog(
    initialDate: LocalDate,
    onDismiss: () -> Unit,
    onSave: (NewTransaction) -> Unit,
) {
    var amountText by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    var category by remember { mutableStateOf<Category?>(null) }
    var billSubcategory by remember { mutableStateOf<String?>(null) }
    var method by remember { mutableStateOf(PaymentMethod.UPI) }
    var type by remember { mutableStateOf(TransactionType.EXPENSE) }
    var selectedDate by remember { mutableStateOf(initialDate) }
    var selectedTime by remember { mutableStateOf(LocalTime.now()) }
    var showDatePicker by remember { mutableStateOf(false) }

    val amount = amountText.toBigDecimalOrNull()
    val canSave = amount != null && amount > BigDecimal.ZERO

    DatePickerDialogHost(
        show = showDatePicker,
        initialDate = selectedDate,
        onDismiss = { showDatePicker = false },
        onDateSelected = {
            selectedDate = it
            showDatePicker = false
        },
    )

    fun save() {
        val value = amount ?: return
        val title = when {
            category?.label == BILLS_CATEGORY && billSubcategory != null -> "$BILLS_CATEGORY - $billSubcategory"
            else -> category?.label ?: type.label
        }
        onSave(
            NewTransaction(
                title = title,
                summary = note.trim().ifBlank { title },
                amount = value,
                timestampMillis = selectedDate.toMillis(selectedTime),
                method = method,
                type = type,
            ),
        )
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        Surface(
            modifier = Modifier.fillMaxSize(),
            color = MaterialTheme.colorScheme.background,
        ) {
            Column(modifier = Modifier.fillMaxSize()) {
                // Top bar: close + title.
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Filled.Close, contentDescription = "Close")
                    }
                    Text(
                        text = "New transaction",
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.SemiBold,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.weight(1f),
                    )
                    Spacer(Modifier.size(48.dp))
                }

                // Segmented type selector.
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(MaterialTheme.colorScheme.surfaceVariant)
                        .padding(4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    SegmentTab(
                        text = "Income",
                        selected = type == TransactionType.INCOME,
                        modifier = Modifier.weight(1f),
                    ) { type = TransactionType.INCOME }
                    SegmentTab(
                        text = "Expense",
                        selected = type == TransactionType.EXPENSE,
                        modifier = Modifier.weight(1f),
                    ) { type = TransactionType.EXPENSE }
                }

                // Date / time bar.
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    IconButton(onClick = { selectedDate = selectedDate.minusDays(1) }) {
                        Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, contentDescription = "Previous day")
                    }
                    PillButton(
                        icon = Icons.Filled.CalendarMonth,
                        text = selectedDate.format(dateBarFormatter),
                        onClick = { showDatePicker = true },
                    )
                    Spacer(Modifier.size(8.dp))
                    PillButton(
                        icon = Icons.Filled.Schedule,
                        text = selectedTime.format(timeBarFormatter),
                        onClick = { },
                    )
                    IconButton(
                        onClick = { selectedDate = selectedDate.plusDays(1) },
                        enabled = selectedDate.isBefore(LocalDate.now()),
                    ) {
                        Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = "Next day")
                    }
                }

                // Payment method selector.
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(MaterialTheme.colorScheme.surfaceVariant)
                        .padding(4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    listOf(
                        PaymentMethod.UPI,
                        PaymentMethod.DEBIT_CARD,
                        PaymentMethod.CREDIT_CARD,
                    ).forEach { option ->
                        SegmentTab(
                            text = option.shortLabel,
                            selected = method == option,
                            modifier = Modifier.weight(1f),
                        ) { method = option }
                    }
                }

                // Big amount.
                Text(
                    text = formatCurrency(amount ?: BigDecimal.ZERO),
                    style = MaterialTheme.typography.displayMedium,
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center,
                    color = if (type == TransactionType.INCOME) {
                        MaterialTheme.colorScheme.primary
                    } else {
                        MaterialTheme.colorScheme.onBackground
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 20.dp, bottom = 8.dp),
                )
                HorizontalDivider(modifier = Modifier.padding(horizontal = 48.dp))

                // Note field.
                OutlinedTextField(
                    value = note,
                    onValueChange = { note = it },
                    placeholder = {
                        Text(
                            text = "Add note",
                            textAlign = TextAlign.Center,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    },
                    singleLine = true,
                    colors = androidx.compose.material3.OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = Color.Transparent,
                        unfocusedBorderColor = Color.Transparent,
                    ),
                    textStyle = MaterialTheme.typography.bodyLarge.copy(textAlign = TextAlign.Center),
                    modifier = Modifier.fillMaxWidth(),
                )

                // Category chips.
                LazyRow(
                    modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
                    contentPadding = PaddingValues(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(categories) { cat ->
                        CategoryChip(
                            category = cat,
                            selected = category == cat,
                        ) {
                            category = cat
                            billSubcategory = cat.subcategories.firstOrNull()
                        }
                    }
                }

                Column(
                    modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = "Bill type",
                        modifier = Modifier.padding(horizontal = 16.dp),
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    LazyRow(
                        modifier = Modifier.fillMaxWidth(),
                        contentPadding = PaddingValues(horizontal = 16.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        items(billSubcategories) { subcategory ->
                            CategoryChip(
                                category = Category(subcategory, billCategory.color),
                                selected = category?.label == BILLS_CATEGORY && billSubcategory == subcategory,
                            ) {
                                category = billCategory
                                billSubcategory = subcategory
                            }
                        }
                    }
                }

                Spacer(Modifier.weight(1f))

                // Numeric keypad.
                Keypad(
                    onDigit = { d -> amountText = appendDigit(amountText, d) },
                    onDecimal = { amountText = appendDecimal(amountText) },
                    onBackspace = { amountText = amountText.dropLast(1) },
                    onClear = { amountText = "" },
                    canSave = canSave,
                    onSave = { save() },
                )
            }
        }
    }
}

private data class Category(
    val label: String,
    val color: Color,
    val subcategories: List<String> = emptyList(),
)

private const val BILLS_CATEGORY = "Bills"

private val billSubcategories = listOf("Electricity", "Postpaid", "Gas")
private val billCategory = Category(BILLS_CATEGORY, Color(0xFFF59E0B), billSubcategories)

private val categories = listOf(
    Category("Food & Drinks", Color(0xFFEF4444)),
    Category("Shopping", Color(0xFFEC4899)),
    Category("Housing", Color(0xFF6366F1)),
    Category("Transport", Color(0xFF10B981)),
    Category("Investment", Color(0xFF14B8A6)),
    billCategory,
    Category("Other", Color(0xFF94A3B8)),
)

private val PaymentMethod.shortLabel: String
    get() = when (this) {
        PaymentMethod.UPI -> "UPI"
        PaymentMethod.DEBIT_CARD -> "Debit"
        PaymentMethod.CREDIT_CARD -> "Credit"
        PaymentMethod.OTHER -> "Other"
    }

private val dateBarFormatter = DateTimeFormatter.ofPattern("dd-MMM-yyyy", Locale.ENGLISH)
private val timeBarFormatter = DateTimeFormatter.ofPattern("hh:mm a", Locale.ENGLISH)

@Composable
private fun SegmentTab(
    text: String,
    selected: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .background(
                if (selected) MaterialTheme.colorScheme.surface else Color.Transparent,
            )
            .clickableRow(onClick)
            .padding(vertical = 12.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.titleMedium,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
            color = if (selected) MaterialTheme.colorScheme.onSurface
            else MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun PillButton(
    icon: ImageVector,
    text: String,
    onClick: () -> Unit,
) {
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(12.dp))
            .clickableRow(onClick)
            .padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(icon, contentDescription = null, modifier = Modifier.size(18.dp))
        Text(text = text, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun AccountPill(
    method: PaymentMethod,
    selected: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(14.dp))
            .background(
                if (selected) method.color().copy(alpha = 0.18f)
                else MaterialTheme.colorScheme.surfaceVariant,
            )
            .clickableRow(onClick)
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Box(
            modifier = Modifier.size(28.dp).clip(CircleShape).background(method.color()),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = method.label.take(1),
                color = Color.White,
                style = MaterialTheme.typography.labelLarge,
                fontWeight = FontWeight.Bold,
            )
        }
        Text(
            text = method.label,
            style = MaterialTheme.typography.titleSmall,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
        )
    }
}

@Composable
private fun CategoryChip(
    category: Category,
    selected: Boolean,
    onClick: () -> Unit,
) {
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(20.dp))
            .background(
                if (selected) category.color.copy(alpha = 0.22f)
                else MaterialTheme.colorScheme.surfaceVariant,
            )
            .clickableRow(onClick)
            .padding(end = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier.size(36.dp).clip(CircleShape).background(category.color),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = category.label.take(1),
                color = Color.White,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
            )
        }
        Spacer(Modifier.size(8.dp))
        Text(
            text = category.label,
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
        )
    }
}

@Composable
private fun Keypad(
    onDigit: (Char) -> Unit,
    onDecimal: () -> Unit,
    onBackspace: () -> Unit,
    onClear: () -> Unit,
    canSave: Boolean,
    onSave: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.surface)
            .padding(8.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        val rows = listOf(
            listOf("7", "8", "9"),
            listOf("4", "5", "6"),
            listOf("1", "2", "3"),
            listOf("C", "0", "."),
        )
        rows.forEach { row ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                row.forEach { key ->
                    KeypadKey(
                        label = key,
                        modifier = Modifier.weight(1f),
                        onClick = {
                            when (key) {
                                "." -> onDecimal()
                                "C" -> onClear()
                                else -> onDigit(key[0])
                            }
                        },
                    )
                }
                // Trailing action column (backspace on row 1, check on last row).
                Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.Center) {
                    when (row) {
                        rows.first() -> KeypadIcon(
                            icon = Icons.Filled.Backspace,
                            onClick = onBackspace,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        rows.last() -> KeypadIcon(
                            icon = Icons.Filled.Check,
                            onClick = { if (canSave) onSave() },
                            modifier = Modifier.fillMaxWidth(),
                            container = if (canSave) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceVariant,
                            tint = if (canSave) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        else -> Spacer(Modifier.fillMaxWidth())
                    }
                }
            }
        }
    }
}

@Composable
private fun KeypadKey(
    label: String,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Box(
        modifier = modifier
            .aspectRatio(1.6f)
            .clip(RoundedCornerShape(12.dp))
            .clickableRow(onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.Medium,
        )
    }
}

@Composable
private fun KeypadIcon(
    icon: ImageVector,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    container: Color = Color.Transparent,
    tint: Color = MaterialTheme.colorScheme.onSurface,
) {
    Box(
        modifier = modifier
            .aspectRatio(1.6f)
            .clip(RoundedCornerShape(12.dp))
            .background(container)
            .clickableRow(onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, contentDescription = null, tint = tint)
    }
}

private fun appendDigit(current: String, digit: Char): String {
    // Guard against overly long input and leading zeros.
    val decimalIndex = current.indexOf('.')
    if (decimalIndex >= 0 && current.length - decimalIndex > 2) return current
    if (current == "0") return digit.toString()
    if (current.length >= 12) return current
    return current + digit
}

private fun appendDecimal(current: String): String {
    if (current.contains('.')) return current
    if (current.isEmpty()) return "0."
    return "$current."
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun DatePickerDialogHost(
    show: Boolean,
    initialDate: LocalDate,
    onDismiss: () -> Unit,
    onDateSelected: (LocalDate) -> Unit,
) {
    if (!show) return
    val datePickerState = rememberDatePickerState(
        initialSelectedDateMillis = initialDate.toUtcMillis(),
    )
    DatePickerDialog(
        onDismissRequest = onDismiss,
        confirmButton = {
            TextButton(
                onClick = {
                    val millis = datePickerState.selectedDateMillis
                    if (millis != null) {
                        onDateSelected(
                            Instant.ofEpochMilli(millis).atZone(ZoneOffset.UTC).toLocalDate(),
                        )
                    } else {
                        onDismiss()
                    }
                },
            ) { Text("OK") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        },
    ) {
        DatePicker(state = datePickerState)
    }
}

private fun String.toBigDecimalOrNull(): BigDecimal? =
    runCatching { BigDecimal(trim().replace(",", "")) }.getOrNull()

private fun LocalDate.toMillis(time: LocalTime = LocalTime.now()): Long =
    atTime(time).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()

private fun LocalDate.toUtcMillis(): Long =
    atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()

@Composable
private fun MonthArrowSelector(
    selectedMonth: YearMonth,
    onSelectMonth: (YearMonth) -> Unit,
) {
    val canGoNext = selectedMonth.isBefore(YearMonth.now())
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 16.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(onClick = { onSelectMonth(selectedMonth.minusMonths(1)) }) {
            Icon(
                Icons.AutoMirrored.Filled.ArrowBack,
                contentDescription = "Previous month",
                tint = MaterialTheme.colorScheme.onSurface,
            )
        }
        Text(
            text = formatMonth(selectedMonth),
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold,
        )
        IconButton(onClick = { onSelectMonth(selectedMonth.plusMonths(1)) }, enabled = canGoNext) {
            Icon(
                Icons.AutoMirrored.Filled.ArrowForward,
                contentDescription = "Next month",
                tint = if (canGoNext) {
                    MaterialTheme.colorScheme.onSurface
                } else {
                    MaterialTheme.colorScheme.onSurface.copy(alpha = 0.3f)
                },
            )
        }
    }
}

@Composable
private fun MonthTotalCard(
    month: YearMonth,
    income: BigDecimal,
    expense: BigDecimal,
    net: BigDecimal,
) {
    Card(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp),
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.primary,
            contentColor = MaterialTheme.colorScheme.onPrimary,
        ),
    ) {
        Column(modifier = Modifier.padding(20.dp)) {
            Text(
                text = formatMonth(month),
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.85f),
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = "Total spent",
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.85f),
            )
            Text(
                text = formatCurrency(expense),
                style = MaterialTheme.typography.displaySmall,
                fontWeight = FontWeight.Bold,
            )
            Spacer(Modifier.height(14.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(24.dp),
            ) {
                MiniStat(label = "Income", value = income)
                MiniStat(label = "Net", value = net)
            }
        }
    }
}

@Composable
private fun MiniStat(label: String, value: BigDecimal) {
    Column {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.75f),
        )
        Text(
            text = formatCurrency(value),
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.SemiBold,
        )
    }
}

@Composable
private fun DaySection(
    day: DaySpend,
    onDeleteManualTransaction: (Long) -> Unit,
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = formatDayLong(day.date),
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    text = formatCurrency(day.expense),
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary,
                )
            }
            day.transactions.forEach { txn ->
                DayTransactionRow(txn, onDeleteManualTransaction = onDeleteManualTransaction)
            }
        }
    }
}

@Composable
private fun DayTransactionRow(
    txn: ExpenseTransaction,
    onDeleteManualTransaction: (Long) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickableRow { expanded = !expanded }
            .animateContentSize(),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier.size(10.dp).clip(CircleShape).background(txn.method.color()),
        )
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                text = txn.displayTitle,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(
                text = txn.displaySummary,
                style = MaterialTheme.typography.bodySmall,
                maxLines = if (expanded) Int.MAX_VALUE else 3,
                overflow = TextOverflow.Ellipsis,
            )
            if (expanded) {
                Text(
                    text = formatCurrency(txn.amount),
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary,
                )
            }
        }
        if (txn.source == TransactionSource.MANUAL) {
            IconButton(onClick = { onDeleteManualTransaction(txn.id) }) {
                Icon(
                    imageVector = Icons.Filled.Delete,
                    contentDescription = "Delete custom transaction",
                    tint = MaterialTheme.colorScheme.error,
                )
            }
        }
        Icon(
            imageVector = if (expanded) Icons.Filled.KeyboardArrowUp else Icons.Filled.KeyboardArrowDown,
            contentDescription = if (expanded) "Collapse" else "Expand",
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun Header(isLoading: Boolean, onRefresh: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column {
            Text(
                text = "Expenses",
                style = MaterialTheme.typography.headlineMedium,
                fontWeight = FontWeight.Bold,
            )
            Text(
                text = "From your SMS, on your device",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (isLoading) {
            CircularProgressIndicator(modifier = Modifier.size(24.dp), strokeWidth = 2.dp)
        } else {
            IconButton(onClick = onRefresh) {
                Icon(Icons.Filled.Refresh, contentDescription = "Refresh")
            }
        }
    }
}

@Composable
private fun MonthHeroCard(
    summary: ExpenseSummary,
    onPrev: () -> Unit,
    onNext: () -> Unit,
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.primary,
            contentColor = MaterialTheme.colorScheme.onPrimary,
        ),
    ) {
        Column(modifier = Modifier.padding(20.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onPrev) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Previous month", tint = MaterialTheme.colorScheme.onPrimary)
                }
                Text(
                    text = formatMonth(summary.selectedMonth),
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                )
                val isCurrentOrFuture = !summary.selectedMonth.isBefore(YearMonth.now())
                IconButton(onClick = onNext, enabled = !isCurrentOrFuture) {
                    Icon(
                        Icons.AutoMirrored.Filled.ArrowForward,
                        contentDescription = "Next month",
                        tint = if (isCurrentOrFuture) {
                            MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.4f)
                        } else {
                            MaterialTheme.colorScheme.onPrimary
                        },
                    )
                }
            }
            Spacer(Modifier.height(4.dp))
            Text(
                text = "Total spent",
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.85f),
            )
            Text(
                text = formatCurrency(summary.selectedMonthTotal),
                style = MaterialTheme.typography.displaySmall,
                fontWeight = FontWeight.Bold,
            )
        }
    }
}

@Composable
private fun YearAndAllTimeRow(summary: ExpenseSummary) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        StatCard(
            label = "This year (${YearMonth.now().year})",
            amount = summary.currentYearTotal,
            modifier = Modifier.weight(1f),
        )
    }
}

@Composable
private fun StatCard(label: String, amount: BigDecimal, modifier: Modifier = Modifier) {
    Card(
        modifier = modifier,
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(
                text = formatCurrency(amount),
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
            )
        }
    }
}

@Composable
private fun MethodBreakdownCard(methods: List<MethodSpend>, total: BigDecimal) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            methods.forEach { method ->
                val fraction = if (total > BigDecimal.ZERO) {
                    method.total.toFloat() / total.toFloat()
                } else 0f
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Box(
                                modifier = Modifier.size(10.dp).clip(CircleShape).background(method.method.color()),
                            )
                            Text(
                                text = "${method.label} · ${method.transactionCount}",
                                style = MaterialTheme.typography.bodyMedium,
                            )
                        }
                        Text(
                            text = formatCurrency(method.total),
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                    LinearProgressIndicator(
                        progress = { fraction },
                        modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)),
                        color = method.method.color(),
                        trackColor = MaterialTheme.colorScheme.surfaceVariant,
                    )
                }
            }
        }
    }
}

@Composable
private fun MonthListCard(
    months: List<MonthlySpend>,
    selectedMonth: YearMonth,
    onSelectMonth: (YearMonth) -> Unit,
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Column(modifier = Modifier.padding(vertical = 4.dp)) {
            months.forEach { monthly ->
                val selected = monthly.yearMonth == selectedMonth
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(
                            if (selected) MaterialTheme.colorScheme.primaryContainer else Color.Transparent,
                        )
                        .clickableRow { onSelectMonth(monthly.yearMonth) }
                        .padding(horizontal = 16.dp, vertical = 14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column {
                        Text(
                            text = formatMonth(monthly.yearMonth),
                            style = MaterialTheme.typography.bodyLarge,
                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        )
                        Text(
                            text = "${monthly.transactionCount} transactions",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Text(
                        text = formatCurrency(monthly.total),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                    )
                }
            }
        }
    }
}

@Composable
private fun TransactionRow(
    txn: ExpenseTransaction,
    onDeleteManualTransaction: (Long) -> Unit,
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(14.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                modifier = Modifier.size(10.dp).clip(CircleShape).background(txn.method.color()),
            )
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = txn.displayTitle,
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(
                    text = txn.displaySummary,
                    style = MaterialTheme.typography.bodySmall,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Text(
                text = formatCurrency(txn.amount),
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
            )
            if (txn.source == TransactionSource.MANUAL) {
                IconButton(onClick = { onDeleteManualTransaction(txn.id) }) {
                    Icon(
                        imageVector = Icons.Filled.Delete,
                        contentDescription = "Delete custom transaction",
                        tint = MaterialTheme.colorScheme.error,
                    )
                }
            }
        }
    }
}

@Composable
private fun SectionTitle(text: String) {
    Text(
        text = text,
        style = MaterialTheme.typography.titleMedium,
        fontWeight = FontWeight.SemiBold,
        modifier = Modifier.padding(top = 4.dp),
    )
}

@Composable
private fun SectionTitle2(text: String, modifier: Modifier = Modifier) {
    Text(
        text = text,
        style = MaterialTheme.typography.titleMedium,
        fontWeight = FontWeight.SemiBold,
        modifier = modifier,
    )
}

@Composable
private fun ErrorBanner(message: String) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer),
    ) {
        Text(
            text = message,
            modifier = Modifier.padding(14.dp),
            color = MaterialTheme.colorScheme.onErrorContainer,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

@Composable
private fun EmptyState(isLoading: Boolean) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Text(
            text = if (isLoading) "Reading your messages…" else "No transactions for this month.",
            modifier = Modifier.padding(20.dp),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun PermissionPrompt(
    modifier: Modifier = Modifier,
    onRequestPermission: () -> Unit,
    errorMessage: String?,
) {
    Column(
        modifier = modifier.padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            text = "SMS Expense Tracker",
            style = MaterialTheme.typography.headlineMedium,
            fontWeight = FontWeight.Bold,
        )
        Spacer(Modifier.height(12.dp))
        Text(
            text = "This app reads SMS locally to find debit and payment messages. No data leaves your device.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(20.dp))
        Button(onClick = onRequestPermission) {
            Text("Grant SMS permission")
        }
        errorMessage?.let {
            Spacer(Modifier.height(12.dp))
            Text(text = it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        }
    }
}
