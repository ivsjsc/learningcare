# LearningCare Notification System - Staging Smoke Test

## Prerequisites

- Staging environment deployed
- Firebase CLI authenticated
- Access to Firebase Console
- Test accounts: Parent A, Parent B, Student A

---

## Test 1: Idempotency - No Duplicate Events

### Steps:
1. Create test attendance record in Firestore:
   ```
   Collection: attendance
   Document: test_attendance_001
   Data:
   {
     studentId: "student_a_001",
     parentUserId: "parent_a_uid",
     studentName: "Test Student A",
     status: "absent",
     date: "2026-06-06",
     sourceTenantId: "learningcare"
   }
   ```

2. Wait 10 seconds for Cloud Function to trigger

3. Check `notification_events` collection:
   ```
   Query: where('idempotencyKey', '==', 'ATTENDANCE_ABSENT_student_a_001_2026-06-06')
   Expected: Exactly 1 document
   ```

4. Create SAME attendance record again (or trigger function manually):
   ```
   Call dispatchNotificationEvent with same params
   ```

5. Check `notification_events` collection again:
   ```
   Expected: Still only 1 document (no duplicate)
   Response should include: { skipped: true, reason: 'duplicate' }
   ```

### Pass Criteria:
- ✅ Only 1 notificationEvent created
- ✅ Second call returns `skipped: true`
- ✅ No duplicate delivery attempts

---

## Test 2: In-App Delivery Created

### Steps:
1. From Test 1, note the `eventId`

2. Check `notification_deliveries` collection:
   ```
   Query: where('eventId', '==', '<eventId from Test 1>')
          where('channel', '==', 'inApp')
   ```

3. Verify delivery document:
   ```
   Expected fields:
   - status: 'sent'
   - channel: 'inApp'
   - providerMessageId: (document ID from familyNotifications)
   - attemptCount: 1
   ```

4. Check `familyNotifications/{parent_a_uid}/items`:
   ```
   Expected: 1 notification with title "Vắng học"
   ```

### Pass Criteria:
- ✅ 1 inApp delivery with status='sent'
- ✅ Notification appears in familyNotifications
- ✅ Vietnamese message formatting correct

---

## Test 3: Provider Failure + Retry

### Steps:
1. Temporarily break Zalo provider (e.g., invalid template ID in env var)

2. Create notification event that would send to Zalo:
   ```
   Call dispatchNotificationEvent with:
   - eventType: TUITION_DUE
   - Ensure user has zaloUserLink with followStatus='following'
   ```

3. Check `notification_deliveries` for Zalo channel:
   ```
   Query: where('channel', '==', 'zalo')
          where('eventId', '==', '<eventId>')
   
   Expected:
   - status: 'failed'
   - errorCode: (non-null)
   - errorMessage: (non-null)
   - attemptCount: 1
   - nextRetryAt: (5 minutes from now)
   ```

4. Wait 6 minutes (or manually trigger `retryFailedNotificationDeliveries`)

5. Check delivery again:
   ```
   Expected:
   - attemptCount: 2
   - nextRetryAt: (15 minutes from first retry)
   ```

### Pass Criteria:
- ✅ Failed delivery logged with error details
- ✅ nextRetryAt set correctly
- ✅ Retry increments attemptCount
- ✅ No crash in Cloud Function logs

---

## Test 4: Tenant Isolation - Parent A Cannot Read Parent B

### Steps:
1. Create notification for Parent B:
   ```
   Collection: notification_events
   Document: evt_test_parent_b
   Data:
   {
     userId: "parent_b_uid",
     studentId: "student_b_001",
     eventType: "TUITION_DUE",
     sourceTenantId: "learningcare"
   }
   ```

2. Login as Parent A in browser

3. Try to read Parent B's notification:
   ```javascript
   // In browser console
   db.collection('notification_events')
     .doc('evt_test_parent_b')
     .get()
   ```

4. Expected: Permission denied error

5. Try to read own notifications:
   ```javascript
   db.collection('notification_events')
     .where('userId', '==', 'parent_a_uid')
     .get()
   ```

6. Expected: Success (only Parent A's notifications)

### Pass Criteria:
- ✅ Parent A cannot read Parent B's notifications
- ✅ Parent A can read own notifications
- ✅ Firestore rules enforced correctly

---

## Test 5: Duplicate studentId Across Tenants

### Steps:
1. Create test data:
   ```
   Tenant A:
   - parentStudentLinks: parent_a_student_123
     parentUserId: parent_a_uid
     studentId: student_123
     sourceTenantId: tenant_a
   
   Tenant B:
   - parentStudentLinks: parent_b_student_123
     parentUserId: parent_b_uid
     studentId: student_123
     sourceTenantId: tenant_b
   ```

2. Create notification for Tenant A's student_123:
   ```
   Call dispatchNotificationEvent:
   - studentId: student_123
   - sourceTenantId: tenant_a
   ```

3. Verify notification sent to Parent A only:
   ```
   Check notification_events:
   - userId should be parent_a_uid
   - Should NOT be parent_b_uid
   ```

4. Login as Parent B, try to access notification:
   ```
   Expected: Permission denied (different tenant)
   ```

### Pass Criteria:
- ✅ Same studentId in different tenants isolated
- ✅ Notifications sent to correct parent only
- ✅ Cross-tenant access blocked

---

## Test 6: Opt-Out Handling

### Steps:
1. Set user preferences to disable Zalo:
   ```javascript
   // In browser console (logged in as Parent A)
   await updateNotificationPreferences(parent_a_uid, {
     channels: { zalo: false }
   })
   ```

2. Create notification event

3. Check `notification_deliveries`:
   ```
   Query: where('eventId', '==', '<eventId>')
   
   Expected:
   - inApp delivery: status='sent'
   - zalo delivery: status='opted_out'
   ```

4. Verify NO Zalo API call made:
   ```
   Check Cloud Functions logs for:
   "⏭️  Zalo skipped: opted out"
   ```

### Pass Criteria:
- ✅ inApp delivery succeeds
- ✅ zalo delivery skipped with status='opted_out'
- ✅ No Zalo API call attempted

---

## Test 7: Rate Limiting

### Steps:
1. Rapidly call `dispatchNotificationEvent` 15 times (as same user):
   ```javascript
   for (let i = 0; i < 15; i++) {
     dispatchNotificationEvent({
       studentId: 'student_a_001',
       eventType: 'CMS_ANNOUNCEMENT',
       templateKey: 'CMS_ANNOUNCEMENT',
       templateData: { title: `Test ${i}`, message: `Test ${i}` }
     })
   }
   ```

2. Expected responses:
   - First 10 calls: success
   - Calls 11-15: `resource-exhausted` error with `retryAfter`

3. Check error response:
   ```
   Expected:
   {
     code: 'resource-exhausted',
     message: 'Rate limit exceeded. Try again in Xs',
     details: { retryAfter: <seconds> }
   }
   ```

### Pass Criteria:
- ✅ Rate limit enforced after 10 requests/minute
- ✅ Error message includes retryAfter
- ✅ Legitimate requests not blocked

---

## Test 8: NotificationCenter UI

### Steps:
1. Navigate to `/internal/notification-center` (logged in as Parent A)

2. Verify dashboard shows:
   - ✅ Summary stats (sent/failed/pending/opted_out counts)
   - ✅ Delivery list with status badges
   - ✅ Failed delivery filter tab
   - ✅ Preference toggles (InApp, Zalo)

3. Toggle Zalo off:
   - Verify preference updates in Firestore
   - Verify UI reflects change

4. Toggle Zalo back on:
   - Verify preference updates
   - Verify UI reflects change

### Pass Criteria:
- ✅ UI loads without errors
- ✅ Stats accurate
- ✅ Filters work
- ✅ Toggles update preferences
- ✅ No console errors

---

## Smoke Test Summary Template

```
Date: YYYY-MM-DD
Tester: <name>
Environment: Staging

Test Results:
- Test 1 (Idempotency): PASS / FAIL
- Test 2 (In-App Delivery): PASS / FAIL
- Test 3 (Provider Failure + Retry): PASS / FAIL
- Test 4 (Tenant Isolation): PASS / FAIL
- Test 5 (Cross-Tenant studentId): PASS / FAIL
- Test 6 (Opt-Out): PASS / FAIL
- Test 7 (Rate Limiting): PASS / FAIL
- Test 8 (NotificationCenter UI): PASS / FAIL

Issues Found:
1. ...
2. ...

Recommendation:
- Ready for production: YES / NO
- Blockers: ...
- Notes: ...
```

---

## Troubleshooting

### Common Issues:

**Test 1 fails (duplicate events)**:
- Check `notification_events` document ID format: should be `evt_<16 hex chars>`
- Verify transaction logic in `notificationDispatcher.js`
- Check Cloud Functions logs for errors

**Test 3 fails (no retry)**:
- Verify `retryFailedNotificationDeliveries` scheduler is deployed
- Check scheduler logs (runs every 5 minutes)
- Verify `nextRetryAt` field format (ISO 8601)

**Test 4 fails (can read other parent's notifications)**:
- Check Firestore rules for `notification_events`
- Verify `canReadLearningCareStudentInTenant()` function
- Check user's custom claims (learningCareRole)

**Test 7 fails (rate limit not enforced)**:
- Verify rate limit code in `notificationDispatcher.js`
- Check function instance count (rate limit is per-instance)
- For production, use Redis-based rate limiting
