# LearningCare Reward Points Audit - Diagnostic Guide

## Current Status Analysis

Based on code review, here's what I've found:

### ✅ Code Architecture (Verified)

1. **LearningCare Frontend** (`src/pages/Rewards.tsx`):
   - Reads `studentRewardPoints/{studentId}` from Firestore
   - Uses `getStudentRewardPoints(studentId)` from `familyDataService.ts`
   - Gets `studentId` from either:
     - `studentSelfViews/{studentUserId}` for STUDENT role
     - `familyStudentViews/{userId}/students/{studentId}` for PARENT role

2. **CenterCare Backend** (`functions/learningcare.js`):
   - `_buildRewardPoints()` function (line 2503-2536):
     - Hardcoded points: present=+10, late=+5, absent=-5
     - Returns `totalPoints: Math.max(0, total)`
     - If no attendance: returns all zeros with empty entries array
   - `_syncStudentAchievements()` function (line 2542-2577):
     - Calls `_buildRewardPoints(allAttendance, studentId, tenantId)`
     - Writes to `studentRewardPoints/{studentId}` with merge
   - `syncLearningCareStudentDashboard()` function:
     - Queries attendance: `users/{tenantId}/attendance` where `student_id == studentId`
     - Passes `projection._rawAttendance` to `_syncStudentAchievements`

### 🔍 Root Cause Investigation Needed

The UI shows all zeros because ONE of these is true:

**Scenario A: No attendance records exist**
- CenterCare hasn't recorded attendance for this student
- Solution: UI should show better empty state

**Scenario B: Attendance exists but has wrong student_id**
- Attendance records use different student_id format
- Solution: Fix attendance recording in CenterCare

**Scenario C: Attendance status values don't match**
- Status might be: "Present", "PRESENT", "P", etc. instead of "present"
- Solution: Normalize status values in `_buildRewardPoints`

**Scenario D: Sync function never called**
- `syncLearningCareStudentDashboard` not triggered after attendance
- Solution: Trigger sync manually or add automation

**Scenario E: Wrong tenantId**
- Attendance queried from wrong tenant's subcollection
- Solution: Verify tenantId mapping

## Steps to Diagnose

### Step 1: Find the studentId being viewed

1. Open LearningCare in browser
2. Navigate to Rewards page
3. Open browser console (F12)
4. Add temporary logging to see studentId:
   ```javascript
   // In Rewards.tsx, add after line 30:
   console.log('Loading rewards for studentId:', studentId);
   ```

### Step 2: Run audit script

```bash
# Navigate to centercare functions directory
cd d:\IVS\Apps\PRODUCTION\centercare\functions

# Run audit (replace with actual studentId)
node ../../learningcare/scripts/audit-rewards.cjs <STUDENT_ID>
```

### Step 3: Manual Firestore check (alternative)

Use Firebase Console or Firestore CLI:

```bash
# Check studentRewardPoints document
firebase firestore:get studentRewardPoints/<STUDENT_ID>

# Check attendance records (need tenantId first)
firebase firestore:get users/<TENANT_ID>/attendance --where="student_id==<STUDENT_ID>"
```

## Expected Fixes

### If attendance exists but rewards are 0:

**Fix 1: Normalize status values in _buildRewardPoints**

```javascript
// In centercare/functions/learningcare.js, line 2518
const s = String(r.status || '').toLowerCase().trim();
```

**Fix 2: Ensure sync is called with allAttendance**

Verify line 2908 in learningcare.js:
```javascript
achievements = await _syncStudentAchievements(
  db, tenantId, studentId,
  projection._rawAttendance || [],  // ← Must be populated
  projection._rawProgress || [],
);
```

### If no attendance exists:

**Fix: Improve UI empty state**

Update `src/pages/Rewards.tsx` to show helpful message when data is all zeros:

```tsx
{rewards && rewards.totalPoints === 0 && rewards.entries.length === 0 && (
  <SparkEmptyState
    icon={<Trophy size={28} />}
    title="Chưa có dữ liệu tích điểm"
    description="Điểm thưởng sẽ được cập nhật sau khi trung tâm ghi nhận điểm danh. Vui lòng liên hệ trung tâm nếu bạn đã đi học nhưng chưa có điểm."
  />
)}
```

## Enhancement Proposal: Reward System Model

### Current Model (Simple)
```typescript
studentRewardPoints/{studentId} {
  studentId: string;
  totalPoints: number;
  totalPresent: number;
  totalLate: number;
  totalAbsent: number;
  entries: Array<{date, classId, status, points}>;
  sourceTenantId: string;
  syncedAt: Timestamp;
  updatedAt: Timestamp;
}
```

### Proposed Enhanced Model

**1. Reward Rules (Configurable)**
```typescript
rewardRules/{ruleId} {
  tenantId: string;
  ruleType: 'attendance' | 'achievement' | 'behavior' | 'campaign';
  trigger: {
    type: 'status' | 'milestone' | 'action';
    value: string; // 'present', 'perfect_week', etc.
  };
  points: number;
  description: string;
  isActive: boolean;
  validFrom?: Timestamp;
  validTo?: Timestamp;
}
```

**2. Reward Ledger (Audit Trail)**
```typescript
rewardLedger/{ledgerId} {
  studentId: string;
  ruleId: string;
  points: number; // positive or negative
  reason: string;
  sourceType: 'attendance' | 'manual' | 'achievement' | 'redemption';
  sourceRef?: string; // reference to attendance doc, etc.
  createdAt: Timestamp;
  createdBy?: string; // staff uid if manual
}
```

**3. Reward Balance (Current State)**
```typescript
rewardBalance/{studentId} {
  studentId: string;
  totalEarned: number;
  totalSpent: number;
  currentBalance: number; // totalEarned - totalSpent
  lastSyncedAt: Timestamp;
  lastCalculatedAt: Timestamp;
}
```

**4. Reward Catalog (Redeemable Items)**
```typescript
rewardCatalog/{itemId} {
  tenantId: string;
  title: string;
  description: string;
  pointCost: number;
  category: 'gift' | 'privilege' | 'discount' | 'badge';
  imageUrl?: string;
  stock?: number; // -1 for unlimited
  isActive: boolean;
  validFrom?: Timestamp;
  validTo?: Timestamp;
}
```

**5. Reward Redemptions**
```typescript
rewardRedemptions/{redemptionId} {
  studentId: string;
  itemId: string;
  pointCost: number;
  status: 'pending' | 'approved' | 'fulfilled' | 'cancelled';
  requestedAt: Timestamp;
  fulfilledAt?: Timestamp;
  fulfilledBy?: string; // staff uid
  notes?: string;
}
```

### Benefits of Enhanced Model

1. **Auditability**: Full ledger of all point changes
2. **Flexibility**: Configurable rules without code changes
3. **Redemption**: Students can spend points
4. **Multi-tenant**: Each tenant can have different rules
5. **Extensible**: Easy to add new earning methods
6. **Transparency**: Clear history of earnings and spending

## Next Steps

1. ✅ Run audit script to identify actual root cause
2. 📋 Document findings (attendance count, status values, sync logs)
3. 🔧 Apply targeted fix based on root cause
4. 🎨 Improve UI empty state
5. 📐 Design enhanced reward model (if needed)
6. 🧪 Test with real data
7. 🚀 Build and deploy

## Files to Potentially Modify

- `centercare/functions/learningcare.js` - Fix sync logic
- `learningcare/src/pages/Rewards.tsx` - Improve empty state
- `learningcare/src/services/familyDataService.ts` - Already correct
- `learningcare/src/types/learningcare.ts` - Add new types if enhancing model
