# Expected Firebase Functions List

**Project:** ivscentercare  
**Last Updated:** 2026-01-06  
**Total Expected Functions:** 55

## Source of Truth
The authoritative Firebase Functions implementation is `IVSJSC-VN/centercare/functions`.
This inventory is retained only as a compatibility checklist for LearningCare consumers.

**Never deploy Functions from the LearningCare repository.**
Backend changes and function inventory updates must be implemented and released from CenterCare.

## Function Categories

### CenterCare Core Functions (46 functions)

#### Auto Attendance (2)
1. autoAttendanceScheduled
2. runAutoAttendanceNow

#### LearningCare Account Management (13)
3. createOrLinkLearningCareParent
4. createOrLinkLearningCareStudent
5. activateParentStudentLink
6. deactivateParentStudentLink
7. saveParentStudentLinkPermissions
8. resyncLearningCareClaims
9. backfillLearningCareStudentView
10. lockLearningCareAccess
11. listLearningCareAccounts
12. resetLearningCareStudentPassword
13. disableLearningCareStudentAccount
14. getLearningCarePortalSnapshot
15. diagnoseLearningCareAccess

#### LearningCare Dashboards (3)
16. getLearningCareParentDashboard
17. getLearningCareStudentDashboard
18. syncLearningCareStudentDashboard
19. syncStudentAchievements

#### LearningCare CMS (16)
20. getLearningCareCmsDashboard
21. saveLearningCareCmsDashboard
22. listLearningCareBanners
23. saveLearningCareBanner
24. deleteLearningCareBanner
25. listLearningCareAnnouncements
26. saveLearningCareAnnouncement
27. deleteLearningCareAnnouncement
28. listLearningCareVouchers
29. saveLearningCareVoucher
30. deleteLearningCareVoucher
31. listLearningCareAchievements
32. saveLearningCareAchievement
33. deleteLearningCareAchievement
34. getLearningCareChannelSettings
35. saveLearningCareChannelSettings

#### Auth & User Management (5)
36. setCustomClaims
37. getUserInfo
38. refreshCustomClaims
39. initializeUser
40. updateUserRole

#### Reporting (2)
41. createMemberSession
42. getReportSourceData

#### Setup (2)
43. setupAdminUser
44. createDefaultData

### LearningCare Notification & Zalo Functions (11 functions)

#### Notification Core (2)
45. dispatchNotificationEvent
46. processNotificationEvent

#### Notification Retry (1)
47. retryFailedNotificationDeliveries

#### Zalo Integration (4)
48. linkZaloAccount
49. getZaloUserLink
50. getNotificationPreferences
51. updateNotificationPreferences

#### Legacy Zalo Notifications (4)
52. notifyAttendance
53. notifyTuition
54. notifyScheduleReminder
55. notifyAchievement

## Deployment Rules

1. **NEVER** use `--force` flag without verifying this list first
2. **ALWAYS** run `scripts/verify-functions-list.cjs` after deployment
3. **BLOCK** deployment if any expected function is missing
4. **INVESTIGATE** if unexpected functions appear

## Verification Command
```bash
node scripts/verify-functions-list.cjs
```

## Update Process
When adding/removing functions:
1. Update this file FIRST
2. Update the authoritative implementation in `IVSJSC-VN/centercare/functions`
3. Update the CenterCare function inventory/tests
4. Deploy from CenterCare and verify
