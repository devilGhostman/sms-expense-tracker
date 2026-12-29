package com.example.expensetracker.domain

import com.example.expensetracker.data.model.ExpenseTransaction
import com.example.expensetracker.data.model.PaymentMethod
import com.example.expensetracker.data.model.TransactionType
import com.example.expensetracker.domain.model.DaySpend
import com.example.expensetracker.domain.model.ExpenseSummary
import com.example.expensetracker.domain.model.MethodSpend
import com.example.expensetracker.domain.model.MonthlySpend
import java.math.BigDecimal
import java.time.Instant
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId

object ExpenseSummarizer {
    fun summarize(
        expenses: List<ExpenseTransaction>,
        selectedMonth: YearMonth,
        zoneId: ZoneId = ZoneId.systemDefault(),
        currentMonth: YearMonth = YearMonth.now(zoneId),
    ): ExpenseSummary {
        val byMonth = expenses.groupBy { it.yearMonth(zoneId) }

        // Dashboard month-wise figures track spending only. Bill reminder/payment SMS pairs
        // can carry the same category and amount, so count those once per month.
        val monthlySpends = byMonth.entries
            .map { (yearMonth, monthTxns) ->
                val monthExpenses = monthTxns.expenses()
                    .dedupeBillDuplicates()
                    .countedSpendExpenses()
                MonthlySpend(
                    yearMonth = yearMonth,
                    total = monthExpenses.sumAmount(),
                    transactionCount = monthExpenses.size,
                )
            }
            .filter { it.transactionCount > 0 }
            .sortedByDescending { it.yearMonth }

        val selectedTransactions = (byMonth[selectedMonth] ?: emptyList())
            .dedupeBillDuplicateExpenses()
            .sortedByDescending { it.timestampMillis }
        val selectedExpenses = selectedTransactions.expenses()
        val selectedCountedExpenses = selectedExpenses.countedSpendExpenses()

        val methodSpends = selectedCountedExpenses
            .groupBy { it.displayTitle }
            .map { (label, txns) ->
                MethodSpend(
                    method = txns.first().method,
                    label = label,
                    total = txns.sumAmount(),
                    transactionCount = txns.size,
                )
            }
            .sortedByDescending { it.total }

        val days = selectedTransactions
            .groupBy { it.localDate(zoneId) }
            .map { (date, dayTxns) ->
                DaySpend(
                    date = date,
                    income = dayTxns.income().sumAmount(),
                    expense = dayTxns.expenses().countedSpendExpenses().sumAmount(),
                    transactions = dayTxns.sortedByDescending { it.timestampMillis },
                )
            }
            .sortedByDescending { it.date }

        return ExpenseSummary(
            currentMonthTotal = monthlySpends.firstOrNull { it.yearMonth == currentMonth }?.total
                ?: BigDecimal.ZERO,
            currentYearTotal = monthlySpends
                .filter { it.yearMonth.year == currentMonth.year }
                .fold(BigDecimal.ZERO) { acc, item -> acc + item.total },
            overallTotal = monthlySpends.fold(BigDecimal.ZERO) { acc, item -> acc + item.total },
            monthlySpends = monthlySpends,
            selectedMonth = selectedMonth,
            selectedMonthTotal = selectedCountedExpenses.sumAmount(),
            selectedMonthMethodSpends = methodSpends,
            selectedMonthTransactions = selectedTransactions,
            selectedMonthIncome = selectedTransactions.income().sumAmount(),
            selectedMonthExpense = selectedCountedExpenses.sumAmount(),
            selectedMonthDays = days,
        )
    }

    private fun ExpenseTransaction.yearMonth(zoneId: ZoneId): YearMonth =
        YearMonth.from(Instant.ofEpochMilli(timestampMillis).atZone(zoneId))

    private fun ExpenseTransaction.localDate(zoneId: ZoneId): LocalDate =
        Instant.ofEpochMilli(timestampMillis).atZone(zoneId).toLocalDate()

    private fun List<ExpenseTransaction>.expenses(): List<ExpenseTransaction> =
        filter { it.type == TransactionType.EXPENSE }

    private fun List<ExpenseTransaction>.income(): List<ExpenseTransaction> =
        filter { it.type == TransactionType.INCOME }

    private fun List<ExpenseTransaction>.countedSpendExpenses(): List<ExpenseTransaction> =
        filter { it.isCountedSpendCategory() }

    private fun List<ExpenseTransaction>.dedupeBillDuplicateExpenses(): List<ExpenseTransaction> {
        val seenBills = mutableSetOf<Pair<String, String>>()
        return filter { transaction ->
            if (transaction.type != TransactionType.EXPENSE || !transaction.isBillCategory()) {
                true
            } else {
                seenBills.add(transaction.displayTitle to transaction.normalizedAmount())
            }
        }
    }

    private fun List<ExpenseTransaction>.dedupeBillDuplicates(): List<ExpenseTransaction> {
        val seenBills = mutableSetOf<Pair<String, String>>()
        return filter { transaction ->
            if (!transaction.isBillCategory()) {
                true
            } else {
                seenBills.add(transaction.displayTitle to transaction.normalizedAmount())
            }
        }
    }

    private fun ExpenseTransaction.isBillCategory(): Boolean =
        displayTitle == "Bills" || displayTitle.startsWith("Bills - ")

    private fun ExpenseTransaction.isCountedSpendCategory(): Boolean =
        isBillCategory() ||
            displayTitle == PaymentMethod.UPI.label ||
            displayTitle == "Debit" ||
            displayTitle == "Credit" ||
            displayTitle == PaymentMethod.DEBIT_CARD.label ||
            displayTitle == PaymentMethod.CREDIT_CARD.label

    private fun ExpenseTransaction.normalizedAmount(): String =
        amount.stripTrailingZeros().toPlainString()

    private fun List<ExpenseTransaction>.sumAmount(): BigDecimal =
        fold(BigDecimal.ZERO) { acc, item -> acc + item.amount }
}
