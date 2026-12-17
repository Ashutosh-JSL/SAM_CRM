# Graph Report - .  (2026-12-17)

## Corpus Check
- 24 files · ~106,202 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 93 nodes · 128 edges · 19 communities detected
- Extraction: 93% EXTRACTED · 7% INFERRED · 0% AMBIGUOUS · INFERRED: 9 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_Community 0|Community 0]]
- [[_COMMUNITY_Community 1|Community 1]]
- [[_COMMUNITY_Community 2|Community 2]]
- [[_COMMUNITY_Community 3|Community 3]]
- [[_COMMUNITY_Community 4|Community 4]]
- [[_COMMUNITY_Community 5|Community 5]]
- [[_COMMUNITY_Community 6|Community 6]]
- [[_COMMUNITY_Community 7|Community 7]]
- [[_COMMUNITY_Community 8|Community 8]]
- [[_COMMUNITY_Community 9|Community 9]]
- [[_COMMUNITY_Community 10|Community 10]]
- [[_COMMUNITY_Community 11|Community 11]]
- [[_COMMUNITY_Community 12|Community 12]]
- [[_COMMUNITY_Community 13|Community 13]]
- [[_COMMUNITY_Community 14|Community 14]]
- [[_COMMUNITY_Community 15|Community 15]]
- [[_COMMUNITY_Community 16|Community 16]]
- [[_COMMUNITY_Community 17|Community 17]]
- [[_COMMUNITY_Community 18|Community 18]]

## God Nodes (most connected - your core abstractions)
1. `POST()` - 20 edges
2. `GET()` - 9 edges
3. `handleSubmit()` - 7 edges
4. `sendReportingOfficerEmail()` - 7 edges
5. `normalizeText()` - 6 edges
6. `robustFetch()` - 6 edges
7. `getConnection()` - 5 edges
8. `loadWorkspaceData()` - 4 edges
9. `ensureSession()` - 4 edges
10. `normalizeRole()` - 4 edges

## Surprising Connections (you probably didn't know these)
- `sendReportingOfficerEmail()` --calls--> `decryptPassword()`  [INFERRED]
  app\api\admin-portal\route.ts → lib\aesEncryption.ts
- `POST()` --calls--> `parseRequiredInteger()`  [EXTRACTED]
  app\api\weight-entries\approval\route.ts → app\api\admin-portal\route.ts
- `GET()` --calls--> `getConnection()`  [INFERRED]
  app\api\weight-entries\route.ts → lib\dbConnect.ts
- `POST()` --calls--> `getConnection()`  [INFERRED]
  app\api\weight-entries\approval\route.ts → lib\dbConnect.ts
- `sendReportingOfficerEmail()` --calls--> `getConnection()`  [INFERRED]
  app\api\admin-portal\route.ts → lib\dbConnect.ts

## Communities

### Community 0 - "Community 0"
Cohesion: 0.16
Nodes (9): getReportingApprovalValue(), getWeightDifferenceBadgeClass(), getWeightDifferenceInputClass(), getWeightDifferenceState(), handleSaveReportingApproval(), handleSendForApproval(), isReportingApprovalLocked(), loadWorkspaceData() (+1 more)

### Community 1 - "Community 1"
Cohesion: 0.19
Nodes (4): addNotification(), handleSubmit(), loadEmployees(), loadRoles()

### Community 2 - "Community 2"
Cohesion: 0.31
Nodes (8): emptyToNull(), formatEmployeeValidationMessage(), isEmployeeCodeList(), isEntryIdList(), isReportingApprovalStatus(), normalizeName(), parseRequiredNumber(), POST()

### Community 3 - "Community 3"
Cohesion: 0.36
Nodes (8): createHttpsAgent(), getAuthToken(), getHostnameFromUrl(), isRetryableError(), parseEmailString(), robustFetch(), sendEmail(), sleep()

### Community 4 - "Community 4"
Cohesion: 0.31
Nodes (7): hasRole(), isMasterRole(), ensureAdminSession(), ensureSession(), GET(), getEmployeeNameExpression(), normalizeRole()

### Community 5 - "Community 5"
Cohesion: 0.4
Nodes (2): getConnection(), getDarwainProfile()

### Community 6 - "Community 6"
Cohesion: 0.6
Nodes (4): normalizeText(), parseRequiredInteger(), renderReportingOfficerEmailTemplate(), sendReportingOfficerEmail()

### Community 7 - "Community 7"
Cohesion: 0.67
Nodes (3): comparePassword(), decryptPassword(), encryptDotNetPassword()

### Community 8 - "Community 8"
Cohesion: 0.67
Nodes (2): loadMasters(), saveMaster()

### Community 9 - "Community 9"
Cohesion: 1.0
Nodes (0): 

### Community 10 - "Community 10"
Cohesion: 1.0
Nodes (0): 

### Community 11 - "Community 11"
Cohesion: 1.0
Nodes (0): 

### Community 12 - "Community 12"
Cohesion: 1.0
Nodes (0): 

### Community 13 - "Community 13"
Cohesion: 1.0
Nodes (0): 

### Community 14 - "Community 14"
Cohesion: 1.0
Nodes (0): 

### Community 15 - "Community 15"
Cohesion: 1.0
Nodes (0): 

### Community 16 - "Community 16"
Cohesion: 1.0
Nodes (0): 

### Community 17 - "Community 17"
Cohesion: 1.0
Nodes (0): 

### Community 18 - "Community 18"
Cohesion: 1.0
Nodes (0): 

## Knowledge Gaps
- **Thin community `Community 9`** (2 nodes): `proxy()`, `proxy.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 10`** (2 nodes): `layout.tsx`, `RootLayout()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 11`** (2 nodes): `providers.tsx`, `Providers()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 12`** (2 nodes): `AppShell.tsx`, `handleLogout()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 13`** (2 nodes): `login.tsx`, `handleSubmit()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 14`** (1 nodes): `next-env.d.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 15`** (1 nodes): `next.config.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 16`** (1 nodes): `route.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 17`** (1 nodes): `page.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 18`** (1 nodes): `next-auth.d.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `POST()` connect `Community 2` to `Community 4`, `Community 5`, `Community 6`?**
  _High betweenness centrality (0.114) - this node is a cross-community bridge._
- **Why does `sendReportingOfficerEmail()` connect `Community 6` to `Community 2`, `Community 3`, `Community 5`, `Community 7`?**
  _High betweenness centrality (0.110) - this node is a cross-community bridge._
- **Why does `sendEmail()` connect `Community 3` to `Community 6`?**
  _High betweenness centrality (0.073) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `sendReportingOfficerEmail()` (e.g. with `getConnection()` and `decryptPassword()`) actually correct?**
  _`sendReportingOfficerEmail()` has 3 INFERRED edges - model-reasoned connections that need verification._