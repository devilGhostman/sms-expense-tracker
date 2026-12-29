package com.example.expensetracker.data.parser

import com.example.expensetracker.data.model.ExpenseTransaction
import com.example.expensetracker.data.model.PaymentMethod
import java.math.BigDecimal
import java.util.Locale

object SmsExpenseParser {
    private val includeKeywords = listOf(
        "debited",
        "debit",
        "spent",
        "paid",
        "purchase",
        "withdrawn",
        "sent",
        "dr",
        "upi",
        "txn",
        "fund",
        "zerodha",
        "kite",
    )

    private val exclusionKeywords = listOf(
        "credited",
        "credit",
        "received",
        "deposited",
        "refund",
        "cashback",
        "reversed",
        "failed",
        "decline",
        "declined",
        // OTP/verification messages mention the txn amount but are not completed spends.
        "otp",
        "one time password",
        "one-time password",
        "verification code",
        "do not share",
        "never share",
        "will be debited",
    )

    private val balanceMarkers = listOf(
        "avl bal",
        "available bal",
        "available balance",
        "bal:",
        "balance",
    )

    private val amountRegex = Regex("""(?i)(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)""")

    private val billSubcategories = listOf(
        "electricity" to "Electricity",
        "postpaid" to "Postpaid",
        "gas" to "Gas",
    )

    fun parse(body: String, timestampMillis: Long): ExpenseTransaction? {
        if (body.isBlank()) return null

        val normalizedBody = body.lowercase(Locale.ROOT)
        // "credit" would exclude "credit card"; check that pairing before the generic exclusions.
        val mentionsCreditCard = normalizedBody.contains("credit card")
        if (includeKeywords.none { normalizedBody.contains(it) }) return null
        if (!mentionsCreditCard && exclusionKeywords.any { normalizedBody.contains(it) }) return null
        if (mentionsCreditCard && exclusionKeywords.filterNot { it == "credit" }.any { normalizedBody.contains(it) }) return null

        val balanceMarkerIndex = balanceMarkers
            .map { normalizedBody.indexOf(it) }
            .filter { it >= 0 }
            .minOrNull()

        val amountMatch = amountRegex.findAll(body)
            .firstOrNull { match -> balanceMarkerIndex == null || match.range.first < balanceMarkerIndex }
            ?: return null

        val amount = runCatching {
            BigDecimal(amountMatch.groupValues[1].replace(",", ""))
        }.getOrNull() ?: return null

        val method = detectMethod(normalizedBody)
        return ExpenseTransaction(
            amount = amount,
            body = body,
            timestampMillis = timestampMillis,
            method = method,
            title = investmentTitleFor(normalizedBody) ?: billTitleFor(normalizedBody) ?: titleFor(method),
            summary = body,
        )
    }

    private fun investmentTitleFor(normalizedBody: String): String? =
        if (
            normalizedBody.contains("fund") ||
            normalizedBody.contains("zerodha") ||
            normalizedBody.contains("kite")
        ) {
            "Investment"
        } else {
            null
        }

    private fun billTitleFor(normalizedBody: String): String? {
        val hasBillContext = normalizedBody.contains("bill") ||
            normalizedBody.contains("recharge") ||
            normalizedBody.contains("utility")
        val subcategory = billSubcategories.firstOrNull { (keyword, _) ->
            normalizedBody.contains(keyword)
        }?.second

        return when {
            subcategory != null -> "Bills - $subcategory"
            hasBillContext -> "Bills"
            else -> null
        }
    }

    private fun titleFor(method: PaymentMethod): String = when (method) {
        PaymentMethod.UPI -> "UPI"
        PaymentMethod.CREDIT_CARD -> "Credit"
        PaymentMethod.DEBIT_CARD -> "Debit"
        PaymentMethod.OTHER -> "Other"
    }

    private fun detectMethod(normalizedBody: String): PaymentMethod = when {
        normalizedBody.contains("credit card") -> PaymentMethod.CREDIT_CARD
        normalizedBody.contains("debit card") -> PaymentMethod.DEBIT_CARD
        normalizedBody.contains("upi") ||
            normalizedBody.contains("vpa") ||
            normalizedBody.contains("@") -> PaymentMethod.UPI
        // A bare "card" mention without credit/debit qualifier is treated as debit card.
        normalizedBody.contains("card") -> PaymentMethod.DEBIT_CARD
        else -> PaymentMethod.OTHER
    }
}
