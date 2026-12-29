package com.localexpensetracker.notifications

import java.math.BigDecimal
import java.util.Locale

data class ClassifiedExpense(
  val amount: BigDecimal,
  val title: String,
)

object NativeExpenseClassifier {
  private val includeKeywords =
    listOf(
      "debited",
      "debit",
      "spent",
      "paid",
      "payment",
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
  private val exclusionKeywords =
    listOf(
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
      "otp",
      "one time password",
      "one-time password",
      "verification code",
      "do not share",
      "never share",
      "will be debited",
      "fetch",
      "fetched",
      "due",
      "outstanding",
      "overdue",
    )
  private val balanceMarkers =
    listOf("avl bal", "available bal", "available balance", "bal:", "balance")
  private val amountRegex =
    Regex("""(?i)(?:rs\.?|inr|₹)\s*(?:dr\.?|cr\.?)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)""")
  private val totalAmountRegex =
    Regex(
      """(?i)total\s*amt\.?\s*:?\s*(?:inr|rs\.?|₹)?\s*(?:dr\.?|cr\.?)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)""",
    )
  fun parse(body: String): ClassifiedExpense? {
    if (body.isBlank()) return null
    val normalized = body.lowercase(Locale.ROOT)
    // Generated / fetch SMS are not realtime spend alerts.
    if (normalized.contains("fetch") || normalized.contains("generated")) return null

    val mentionsCreditCard = normalized.contains("credit card")
    val isCreditCardBillPayment =
      mentionsCreditCard &&
        (Regex("""\bpaid\b""").containsMatchIn(normalized) ||
          normalized.contains("payment received") ||
          normalized.contains("payment has been") ||
          normalized.contains("payment was") ||
          normalized.contains("successfully") ||
          (normalized.contains("payment of") &&
            (normalized.contains("towards") ||
              normalized.contains("received") ||
              normalized.contains("made") ||
              normalized.contains("thank") ||
              normalized.contains("successful"))) ||
          (normalized.contains("towards") && normalized.contains("payment")))
    if (includeKeywords.none(normalized::contains)) return null
    var exclusions =
      if (mentionsCreditCard) exclusionKeywords.filterNot { it == "credit" }
      else exclusionKeywords
    if (isCreditCardBillPayment) {
      exclusions =
        exclusions.filterNot {
          it == "received" ||
            it == "credited" ||
            it == "due" ||
            it == "outstanding" ||
            it == "overdue"
        }
    }
    if (exclusions.any(normalized::contains)) return null

    val balanceIndex =
      balanceMarkers.map(normalized::indexOf).filter { it >= 0 }.minOrNull()
    val match =
      amountRegex.findAll(body).firstOrNull {
        balanceIndex == null || it.range.first < balanceIndex
      } ?: return null
    val amount =
      runCatching { BigDecimal(match.groupValues[1].replace(",", "")) }.getOrNull()
        ?: return null
    return ClassifiedExpense(amount, titleFor(normalized))
  }

  fun countsTowardBudget(title: String): Boolean =
    title == "UPI" ||
      title == "Debit" ||
      title == "Credit" ||
      title == "Debit Card" ||
      title == "Credit Card" ||
      title == "Bills" ||
      title.startsWith("Bills - ")

  private fun titleFor(body: String): String {
    if (
      body.contains("fund") || body.contains("zerodha") || body.contains("kite")
    ) {
      return "Investment"
    }
    val bill =
      listOf(
        "electricity" to "Electricity",
        "postpaid" to "Postpaid",
        "gas" to "Gas",
        "credit card" to "Credit Card",
      ).firstOrNull { body.contains(it.first) }?.second
    if (bill != null) return "Bills - $bill"
    if (
      body.contains("bill") ||
        body.contains("recharge") ||
        body.contains("utility")
    ) {
      return "Bills"
    }
    return when {
      body.contains("credit card") -> "Credit"
      body.contains("debit card") || body.contains("card") -> "Debit"
      body.contains("upi") || body.contains("vpa") || body.contains("@") -> "UPI"
      else -> "Other"
    }
  }
}
