package com.localexpensetracker.notifications

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NotificationLogicTest {
  @Test
  fun classifierMatchesSuccessfulExpenseRules() {
    val expense =
      NativeExpenseClassifier.parse(
        "A/c XX123 debited by Rs. 1,234.50 on UPI txn. Avl Bal Rs. 9,000.00",
      )
    assertEquals("1234.50", expense?.amount?.toPlainString())
    assertEquals("UPI", expense?.title)
  }

  @Test
  fun classifierRejectsSensitiveAndUnsuccessfulMessages() {
    assertNull(
      NativeExpenseClassifier.parse(
        "123456 is your OTP for txn of Rs. 4,999.00. Do not share.",
      ),
    )
    assertNull(
      NativeExpenseClassifier.parse("UPI txn failed for INR 99.00"),
    )
    assertNull(
      NativeExpenseClassifier.parse("Your account credited by Rs. 500.00"),
    )
  }

  @Test
  fun classifierKeepsNotificationContentPrivate() {
    val expense =
      NativeExpenseClassifier.parse(
        "Rs. 2,000 spent on your Credit Card ending 9876 at AIRLINE",
      )
    assertEquals("Credit", expense?.title)
    assertFalse(expense?.title.orEmpty().contains("9876"))
  }

  @Test
  fun multipartBodiesAndDuplicateKeysAreStable() {
    val body =
      ExpenseSmsReceiver.combineMessageBodies(
        listOf("Rs. 450 debited ", "via UPI"),
      )
    assertEquals("Rs. 450 debited via UPI", body)
    assertEquals(
      ExpenseSmsReceiver.deliveryKey(123, body),
      ExpenseSmsReceiver.deliveryKey(123, body),
    )
  }

  @Test
  fun budgetThresholdsAreIdempotentAndConfigurable() {
    assertEquals(
      listOf(80),
      BudgetThresholds.reached(850.0, 1000.0, true, true) { false },
    )
    assertEquals(
      listOf(100),
      BudgetThresholds.reached(1100.0, 1000.0, true, true) { it == 80 },
    )
    assertTrue(
      BudgetThresholds.reached(1100.0, 1000.0, false, false) { false }
        .isEmpty(),
    )
  }
}
