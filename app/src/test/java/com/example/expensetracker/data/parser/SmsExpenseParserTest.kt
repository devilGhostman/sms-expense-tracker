package com.example.expensetracker.data.parser

import com.example.expensetracker.data.model.PaymentMethod
import java.math.BigDecimal
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class SmsExpenseParserTest {
    @Test
    fun parse_debitedWithRsPrefix_returnsAmount() {
        val body = "A/c XX123 debited by Rs. 1,234.50 on UPI txn. Avl Bal Rs. 9,000.00"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertNotNull(result)
        assertEquals(BigDecimal("1234.50"), result?.amount)
    }

    @Test
    fun parse_paidWithInrPrefix_returnsAmount() {
        val body = "INR 250 paid to STORE via UPI txn id 12345"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertNotNull(result)
        assertEquals(BigDecimal("250"), result?.amount)
    }

    @Test
    fun parse_creditMessage_returnsNull() {
        val body = "Your account credited by Rs. 500.00"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertNull(result)
    }

    @Test
    fun parse_balanceOnly_returnsNull() {
        val body = "Available balance Rs. 10,000.00 in your account"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertNull(result)
    }

    @Test
    fun parse_failedPayment_returnsNull() {
        val body = "UPI txn failed for INR 99.00"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertNull(result)
    }


    @Test
    fun parse_declinedPayment_returnsNull() {
        val body = "Payment declined for INR 750 via UPI"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertNull(result)
    }

    @Test
    fun parse_declinePayment_returnsNull() {
        val body = "Card decline for Rs. 499 at STORE"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertNull(result)
    }

    @Test
    fun parse_debitWithOnlyBalanceAmountAfterMarker_returnsNull() {
        val body = "Debit card used. Available balance Rs. 900.00"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertNull(result)
    }

    @Test
    fun parse_otpForTransaction_returnsNull() {
        val body = "123456 is your OTP for txn of Rs. 4,999.00 at MERCHANT. Do not share with anyone."

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertNull(result)
    }

    @Test
    fun parse_oneTimePasswordForPayment_returnsNull() {
        val body = "Use one time password 998877 to complete payment of INR 750 via UPI"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertNull(result)
    }

    @Test
    fun parse_pendingWillBeDebited_returnsNull() {
        val body = "Rs. 1200 will be debited from your account for UPI mandate"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertNull(result)
    }

    @Test
    fun parse_actualDebitMessage_stillReturnsAmount() {
        val body = "A/c XX123 debited by Rs. 4,999.00 at MERCHANT on 12-07-26. Avl Bal Rs. 5,001.00"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertNotNull(result)
        assertEquals(BigDecimal("4999.00"), result?.amount)
    }

    @Test
    fun parse_upiMessage_detectsUpiMethod() {
        val body = "Rs. 300 paid to shop@upi via UPI"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertEquals(PaymentMethod.UPI, result?.method)
    }

    @Test
    fun parse_debitCardMessage_detectsDebitCard() {
        val body = "Rs. 500 spent on Debit Card ending 1234 at STORE"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertEquals(PaymentMethod.DEBIT_CARD, result?.method)
    }

    @Test
    fun parse_creditCardMessage_detectsCreditCardAndCounts() {
        val body = "Rs. 2,000 spent on your Credit Card ending 9876 at AIRLINE"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertNotNull(result)
        assertEquals(BigDecimal("2000"), result?.amount)
        assertEquals(PaymentMethod.CREDIT_CARD, result?.method)
    }

    @Test
    fun parse_genericDebit_detectsOtherMethodButCounts() {
        val body = "Rs. 100 debited from A/c XX99 for netbanking transfer txn"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertNotNull(result)
        assertEquals(PaymentMethod.OTHER, result?.method)
    }


    @Test
    fun parse_electricityBill_setsBillsSubcategoryTitle() {
        val body = "INR 1200 paid for electricity bill via UPI"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertEquals("Bills - Electricity", result?.displayTitle)
    }

    @Test
    fun parse_postpaidRecharge_setsBillsSubcategoryTitle() {
        val body = "Rs. 799 paid for postpaid recharge via card"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertEquals("Bills - Postpaid", result?.displayTitle)
    }

    @Test
    fun parse_gasBill_setsBillsSubcategoryTitle() {
        val body = "Rs. 950 debited for gas bill payment txn"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertEquals("Bills - Gas", result?.displayTitle)
    }
    @Test
    fun parse_fundMessage_setsInvestmentTitle() {
        val body = "INR 5000 paid for mutual fund investment via UPI"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertEquals("Investment", result?.displayTitle)
    }

    @Test
    fun parse_zerodhaMessage_setsInvestmentTitle() {
        val body = "Rs. 2500 debited for Zerodha Kite order txn"

        val result = SmsExpenseParser.parse(body, timestampMillis = 123L)

        assertEquals("Investment", result?.displayTitle)
    }

}
