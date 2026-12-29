package com.example.expensetracker.ui

import java.math.BigDecimal
import java.math.RoundingMode
import java.text.DecimalFormat
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale

private val monthFormatter = DateTimeFormatter.ofPattern("MMMM yyyy", Locale.ENGLISH)
private val shortMonthFormatter = DateTimeFormatter.ofPattern("MMM yyyy", Locale.ENGLISH)
private val chipMonthFormatter = DateTimeFormatter.ofPattern("MMM ''yy", Locale.ENGLISH)
private val dayLongFormatter = DateTimeFormatter.ofPattern("EEE, d MMM", Locale.ENGLISH)
private val groupedFormat = DecimalFormat("#,##0.00")

fun formatCurrency(amount: BigDecimal): String =
    "\u20b9" + groupedFormat.format(amount.setScale(2, RoundingMode.HALF_UP))

fun formatMonth(yearMonth: YearMonth): String = yearMonth.format(monthFormatter)

fun formatMonthShort(yearMonth: YearMonth): String = yearMonth.format(shortMonthFormatter)

fun formatMonthChip(yearMonth: YearMonth): String = yearMonth.format(chipMonthFormatter)

fun formatDayLong(date: LocalDate): String = date.format(dayLongFormatter)
