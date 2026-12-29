package com.example.expensetracker.domain

import com.example.expensetracker.data.model.ExpenseTransaction
import com.example.expensetracker.data.model.PaymentMethod
import java.math.BigDecimal
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Test

class ExpenseSummarizerTest {
    private val zone = ZoneId.of("Asia/Kolkata")

    private fun expenseOn(
        date: LocalDate,
        amount: String,
        method: PaymentMethod = PaymentMethod.OTHER,
    ): ExpenseTransaction =
        ExpenseTransaction(
            amount = BigDecimal(amount),
            body = "test",
            timestampMillis = date.atStartOfDay(zone).toInstant().toEpochMilli(),
            method = method,
        )

    @Test
    fun summarize_emptyList_returnsZeroTotals() {
        val summary = ExpenseSummarizer.summarize(
            expenses = emptyList(),
            selectedMonth = YearMonth.of(2026, 7),
            zoneId = zone,
            currentMonth = YearMonth.of(2026, 7),
        )

        assertEquals(BigDecimal.ZERO, summary.currentMonthTotal)
        assertEquals(BigDecimal.ZERO, summary.currentYearTotal)
        assertEquals(BigDecimal.ZERO, summary.overallTotal)
        assertEquals(0, summary.monthlySpends.size)
        assertEquals(BigDecimal.ZERO, summary.selectedMonthTotal)
    }

    @Test
    fun summarize_groupsByMonth_newestFirst() {
        val summary = ExpenseSummarizer.summarize(
            expenses = listOf(
                expenseOn(LocalDate.of(2026, 6, 10), "100", PaymentMethod.UPI),
                expenseOn(LocalDate.of(2026, 7, 1), "200.50", PaymentMethod.UPI),
                expenseOn(LocalDate.of(2026, 6, 25), "50", PaymentMethod.UPI),
            ),
            selectedMonth = YearMonth.of(2026, 7),
            zoneId = zone,
            currentMonth = YearMonth.of(2026, 7),
        )

        assertEquals(2, summary.monthlySpends.size)
        assertEquals(YearMonth.of(2026, 7), summary.monthlySpends[0].yearMonth)
        assertEquals(BigDecimal("200.50"), summary.monthlySpends[0].total)
        assertEquals(1, summary.monthlySpends[0].transactionCount)
        assertEquals(YearMonth.of(2026, 6), summary.monthlySpends[1].yearMonth)
        assertEquals(BigDecimal("150"), summary.monthlySpends[1].total)
        assertEquals(2, summary.monthlySpends[1].transactionCount)
    }

    @Test
    fun summarize_currentMonthAndYearTotals() {
        val summary = ExpenseSummarizer.summarize(
            expenses = listOf(
                expenseOn(LocalDate.of(2026, 7, 5), "300", PaymentMethod.UPI),
                expenseOn(LocalDate.of(2026, 1, 15), "700", PaymentMethod.UPI),
                expenseOn(LocalDate.of(2025, 12, 20), "1000", PaymentMethod.UPI),
            ),
            selectedMonth = YearMonth.of(2026, 7),
            zoneId = zone,
            currentMonth = YearMonth.of(2026, 7),
        )

        assertEquals(BigDecimal("300"), summary.currentMonthTotal)
        assertEquals(BigDecimal("1000"), summary.currentYearTotal)
        assertEquals(BigDecimal("2000"), summary.overallTotal)
    }

    @Test
    fun summarize_selectedMonth_scopesTransactionsAndMethods() {
        val summary = ExpenseSummarizer.summarize(
            expenses = listOf(
                expenseOn(LocalDate.of(2026, 6, 10), "100", PaymentMethod.UPI),
                expenseOn(LocalDate.of(2026, 6, 12), "40", PaymentMethod.UPI),
                expenseOn(LocalDate.of(2026, 6, 20), "500", PaymentMethod.CREDIT_CARD),
                expenseOn(LocalDate.of(2026, 7, 1), "999", PaymentMethod.DEBIT_CARD),
            ),
            selectedMonth = YearMonth.of(2026, 6),
            zoneId = zone,
            currentMonth = YearMonth.of(2026, 7),
        )

        assertEquals(YearMonth.of(2026, 6), summary.selectedMonth)
        assertEquals(BigDecimal("640"), summary.selectedMonthTotal)
        assertEquals(3, summary.selectedMonthTransactions.size)
        // Credit card (500) is the biggest, so it sorts first.
        assertEquals(PaymentMethod.CREDIT_CARD, summary.selectedMonthMethodSpends[0].method)
        assertEquals(BigDecimal("500"), summary.selectedMonthMethodSpends[0].total)
        val upi = summary.selectedMonthMethodSpends.first { it.method == PaymentMethod.UPI }
        assertEquals(BigDecimal("140"), upi.total)
        assertEquals(2, upi.transactionCount)
    }

    @Test
    fun summarize_billTitles_groupAsSeparateCategories() {
        val summary = ExpenseSummarizer.summarize(
            expenses = listOf(
                expenseOn(LocalDate.of(2026, 6, 10), "100", PaymentMethod.UPI).copy(title = "Bills - Electricity"),
                expenseOn(LocalDate.of(2026, 6, 11), "200", PaymentMethod.UPI).copy(title = "Bills - Gas"),
                expenseOn(LocalDate.of(2026, 6, 12), "300", PaymentMethod.UPI).copy(title = "Bills - Postpaid"),
            ),
            selectedMonth = YearMonth.of(2026, 6),
            zoneId = zone,
            currentMonth = YearMonth.of(2026, 7),
        )

        val labels = summary.selectedMonthMethodSpends.map { it.label }.toSet()
        assertEquals(setOf("Bills - Electricity", "Bills - Gas", "Bills - Postpaid"), labels)
    }

    @Test
    fun summarize_duplicateBillAmountInSameCategoryAndMonth_countsOnce() {
        val summary = ExpenseSummarizer.summarize(
            expenses = listOf(
                expenseOn(LocalDate.of(2026, 6, 10), "1200", PaymentMethod.UPI).copy(title = "Bills - Electricity"),
                expenseOn(LocalDate.of(2026, 6, 11), "1200.00", PaymentMethod.UPI).copy(title = "Bills - Electricity"),
                expenseOn(LocalDate.of(2026, 6, 12), "1200", PaymentMethod.UPI).copy(title = "Bills - Gas"),
                expenseOn(LocalDate.of(2026, 6, 13), "1200", PaymentMethod.OTHER),
                expenseOn(LocalDate.of(2026, 6, 14), "1200.00", PaymentMethod.OTHER),
                expenseOn(LocalDate.of(2026, 6, 15), "5000", PaymentMethod.UPI).copy(title = "Investment"),
                expenseOn(LocalDate.of(2026, 7, 1), "1200", PaymentMethod.UPI).copy(title = "Bills - Electricity"),
            ),
            selectedMonth = YearMonth.of(2026, 6),
            zoneId = zone,
            currentMonth = YearMonth.of(2026, 6),
        )

        assertEquals(BigDecimal("2400"), summary.selectedMonthTotal)
        assertEquals(5, summary.selectedMonthTransactions.size)
        assertEquals(BigDecimal("2400"), summary.currentMonthTotal)
        assertEquals(BigDecimal("3600"), summary.overallTotal)
        val electricity = summary.selectedMonthMethodSpends.first { it.label == "Bills - Electricity" }
        assertEquals(BigDecimal("1200"), electricity.total)
        assertEquals(1, electricity.transactionCount)
        val labels = summary.selectedMonthMethodSpends.map { it.label }.toSet()
        assertEquals(setOf("Bills - Electricity", "Bills - Gas"), labels)
    }

    @Test
    fun summarize_noSelectedMonthExpenses_selectedTotalIsZero() {
        val summary = ExpenseSummarizer.summarize(
            expenses = listOf(expenseOn(LocalDate.of(2026, 5, 5), "300")),
            selectedMonth = YearMonth.of(2026, 7),
            zoneId = zone,
            currentMonth = YearMonth.of(2026, 7),
        )

        assertEquals(BigDecimal.ZERO, summary.selectedMonthTotal)
        assertEquals(0, summary.selectedMonthTransactions.size)
    }
}
