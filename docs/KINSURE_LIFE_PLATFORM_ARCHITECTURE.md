# KINSURE LIFE PLATFORM — Enterprise B2B & B2C Digital Platform Architecture

> [!NOTE]
> This blueprint extends the existing **KINS Life Insurance Core System** (73 Oracle 19c tables, 59 sequences, 7 PL/SQL packages) with two full commercial-grade digital distribution portals (**B2C Direct Customer Portal** and **B2B Insurance Distribution Portal**), unified under a consistent multi-tenant, RBAC-enforced **KINSURE LIFE PLATFORM** architecture.

---

## 1. Solution Architecture Document

### 1.1 High-Level 3-Portal Enterprise Architecture

```mermaid
flowchart TB
    subgraph Channels["Digital Distribution Channels (React + TypeScript SPA)"]
        B2C["B2C Customer Portal\n/b2c/*\nDirect Policyholders & Prospects"]
        B2B["B2B Partner Portal\n/b2b/*\nAgents, Brokers, Bancassurance, Corporates, TPAs"]
        ADM["Internal Admin Portal\n/*\nUnderwriters, Policy Admin, Claims, Finance, RI"]
    end

    subgraph Security["API Gateway & Security Layer (Express + TypeScript)"]
        JWT["Channel-Aware JWT & Cookie Auth\n(ADMIN | B2B | B2C)"]
        RBAC["RBAC & Scope Isolation Middleware\n(ORG_ID / CUSTOMER_ID / TENANT_ID)"]
        OTP["OTP Verification & Rate Limiter"]
        AUDIT["System Audit Trail Middleware\n(T_SYSTEM_AUDIT_LOG)"]
    end

    subgraph Services["Domain Service Layer (Node.js + TypeScript)"]
        S_PORTAL["Portal Auth, Org Onboarding,\nNotifications & Service Requests"]
        S_PROD["Product Factory & Rating Engine\n(PKG_TARIFF / PKG_PROPOSAL_TARIFF)"]
        S_NB["New Business: Quick Quote,\nIL Proposals, Group Life Quotes & EOI"]
        S_POL["Policy Admin, Endorsements,\nServicing, Surrender, Lapse, Maturity, Paid-Up, Loans"]
        S_FIN["Premium Collections, Bulk Payroll,\nCommissions & GL Accounting"]
        S_CLM["Claims Adjudication, Reinsurance\n& Regulatory/BI Reports"]
    end

    subgraph DB["Oracle Database 19c (KINS Schema @ localhost:1521/ORCL)"]
        DB_CORE["73 Existing Core Insurance Tables\n+ 59 Sequences + 7 PL/SQL Packages"]
        DB_PORTAL["New B2B / B2C Portal Tables\n(Organizations, Branches, Customer Auth,\nOTP, Service Requests, Support, ULIP Funds)"]
    end

    B2C --> JWT
    B2B --> JWT
    ADM --> JWT
    JWT --> RBAC --> OTP --> AUDIT
    AUDIT --> S_PORTAL & S_PROD & S_NB & S_POL & S_FIN & S_CLM
    S_PORTAL & S_PROD & S_NB & S_POL & S_FIN & S_CLM --> DB_CORE & DB_PORTAL
```

### 1.2 Architectural Principles
- **Zero Duplication of Core Insurance Engines**: B2C and B2B portals invoke the exact same Oracle 19c Product Factory (`MTBL_PRODUCT`, `MTBL_COVER`, `M_LIFE_TARIFF_HEAD/DETAIL`), Actuarial Rating Packages (`PKG_TARIFF`, `PKG_PROPOSAL_TARIFF`), Proposal/Policy Lifecycle (`T_PROPOSAL_*`, `T_POLICY_*`), Group Life Engine (`T_GL_*`), Commission Package (`PKG_COMMISSION`), Claims Package (`PKG_CLAIMS`), and Reinsurance Package (`PKG_REINSURANCE`).
- **Strict Tenant, Organization & Customer Data Isolation**:
  - **B2C Tokens** carry `portalType: 'B2C'`, `customerId`, `custCode`, `email`, `mobile`, `tenantId`. Every B2C query filters strictly to the authenticated customer's own policies, proposals, receipts, service requests, and claims.
  - **B2B Tokens** carry `portalType: 'B2B'`, `orgId`, `orgCode`, `partnerType`, `branchId`, `intermediaryId`, `userGroup`, `tenantId`. Every B2B query scopes strictly to `ORG_ID` / `INTERMEDIARY_ID` so Partner A can never see Partner B's customers, policies, or commissions.
  - **Admin Tokens** carry `portalType: 'ADMIN'`, `userId`, `userGroup`, retaining full backward compatibility with all existing Core Administration routes.
- **Multi-Country & Multi-Currency Ready**: Organizations and products carry `COUNTRY_CODE`, `CURRENCY_CODE`, and `TENANT_ID` columns.

---

## 2. Application Module Structure

```text
SOURCE/
├── database/
│   ├── (existing core scripts: policy_servicing, commission, reinsurance, reports, payroll, ...)
│   ├── portal_b2b_b2c_phase1.sql        # Portal Foundation: Orgs, Branches, B2C Auth, OTP, Notifications, Service Requests, Support
│   └── portal_b2b_b2c_phase2.sql        # Extended B2B Product Access, ULIP Funds, Online Payments & Partner Docs
├── docs/
│   └── KINSURE_LIFE_PLATFORM_ARCHITECTURE.md
├── backend/src/
│   ├── config/                          # Oracle 19c pool & env configuration (KINS/KINS@localhost:1521/ORCL via .env)
│   ├── middleware/
│   │   ├── authMiddleware.ts            # Existing Core Admin JWT middleware
│   │   ├── portalAuthMiddleware.ts      # Channel-aware JWT + RBAC + Org/Customer Isolation guard
│   │   └── auditMiddleware.ts           # System-wide audit trail
│   ├── types/
│   │   ├── portal.ts                    # B2C, B2B, Organization, OTP, Service Request & Dashboard types
│   │   └── (existing core types)
│   ├── repositories/
│   │   ├── portalRepository.ts          # Oracle 19c queries for B2B Orgs, Branches, B2C Auth, OTP, Dashboards, Service Requests
│   │   └── (existing core repositories: proposal, policy, policyServicing, groupLife, claim, commission, product, tariff, ...)
│   ├── controllers/
│   │   ├── portalAuthController.ts      # B2C Register/OTP/Login, B2B Org Register/Login, Session Me
│   │   ├── portalB2CController.ts       # B2C Dashboard, My Policies, Quotes/Catalogue, Service Requests, Support
│   │   ├── portalB2BController.ts       # B2B Dashboard, Branches, Org Users, Partner Quotes/Proposals, Commissions
│   │   └── portalAdminController.ts     # Admin Organization Approvals & Portal Governance
│   └── routes/
│       ├── portalRoutes.ts              # Mounted at /api/portal/*
│       └── (existing 19 core routes)
└── frontend/src/
    ├── hooks/
    │   ├── AuthContext.tsx              # Existing Admin Auth Context
    │   └── PortalAuthContext.tsx        # Dedicated B2C & B2B Portal Auth Context (separate token/session per portal)
    ├── components/
    │   ├── portal/
    │   │   ├── B2CLayout.tsx            # Dedicated B2C Customer Portal Shell (Sidebar, Topbar, Notifications, Breadcrumbs)
    │   │   └── B2BLayout.tsx            # Dedicated B2B Partner Portal Shell (Org Banner, Sidebar, Branch Badge)
    │   └── (existing Core Admin components)
    ├── pages/
    │   ├── portal/
    │   │   ├── PortalGatewayPage.tsx    # Unified KINSURE LIFE PLATFORM 3-Channel Entry Selector
    │   │   ├── b2c/
    │   │   │   ├── B2CLoginPage.tsx     # Customer Login + Registration + OTP Verification
    │   │   │   └── B2CDashboardPage.tsx # Live Customer Dashboard + Quick Actions (Policies, Calculator, Requests, Claims)
    │   │   ├── b2b/
    │   │   │   ├── B2BLoginPage.tsx     # Partner Login + Organization Registration (8 Partner Types)
    │   │   │   └── B2BDashboardPage.tsx # Live Partner Performance Dashboard + Org Management
    │   │   └── admin/
    │   │       └── PartnerOrganizationsPage.tsx # Admin Approval Console for B2B Organizations
    │   └── (existing 25 Core Admin pages)
    └── services/
        ├── portalService.ts             # B2C, B2B & Admin Portal REST client
        └── (existing core services)
```

---

## 3. Database ER Diagram

```mermaid
erDiagram
    T_PORTAL_ORGANIZATION ||--o{ T_PORTAL_ORG_BRANCH : "has branches"
    T_PORTAL_ORGANIZATION ||--o{ MTBL_USER : "employs B2B users"
    T_PORTAL_ORGANIZATION ||--o| T_COMM_INTERMEDIARY : "linked intermediary"
    T_PORTAL_ORGANIZATION ||--o{ T_PORTAL_ORG_PRODUCT : "authorized products"
    MTBL_PRODUCT ||--o{ T_PORTAL_ORG_PRODUCT : "mapped to"

    MTBL_CUSTOMER ||--o| T_PORTAL_CUSTOMER_AUTH : "portal login"
    T_PORTAL_CUSTOMER_AUTH ||--o{ T_PORTAL_OTP : "verifies via"
    T_PORTAL_CUSTOMER_AUTH ||--o{ T_PORTAL_SERVICE_REQUEST : "submits"
    T_PORTAL_CUSTOMER_AUTH ||--o{ T_PORTAL_SUPPORT_TICKET : "raises"

    MTBL_PRODUCT ||--o{ T_PROPOSAL_INFO : "quoted/proposed"
    T_PROPOSAL_INFO ||--o| T_POLICY_INFO : "converts to"
    T_POLICY_INFO ||--|| T_POLICY_ASSURED : "insures"
    T_POLICY_INFO ||--o{ T_POLICY_PREMIUM_RECEIPT : "collects"
    T_POLICY_INFO ||--o{ T_POLICY_PREMIUM_SCHEDULE : "schedules"
    T_POLICY_INFO ||--o{ T_CLAIM_MASTER : "claims"
    T_POLICY_INFO ||--o{ T_POLICY_COMMISSION : "earns"
    T_POLICY_INFO ||--o{ T_PORTAL_SERVICE_REQUEST : "serviced by"
    T_PORTAL_ORGANIZATION ||--o{ T_PROPOSAL_INFO : "originates (ORG_ID)"
    T_PORTAL_ORGANIZATION ||--o{ T_POLICY_INFO : "distributes (ORG_ID)"

    T_PORTAL_ORGANIZATION {
        number ORG_ID PK
        varchar2 ORG_CODE UK
        varchar2 ORG_NAME
        varchar2 PARTNER_TYPE
        varchar2 LICENSE_NO
        varchar2 COUNTRY_CODE
        varchar2 CURRENCY_CODE
        varchar2 APPROVAL_STATUS
        number INTERMEDIARY_ID FK
        varchar2 TENANT_ID
    }

    T_PORTAL_ORG_BRANCH {
        number BRANCH_ID PK
        number ORG_ID FK
        varchar2 BRANCH_CODE
        varchar2 BRANCH_NAME
        varchar2 CITY
        varchar2 STATUS
    }

    T_PORTAL_CUSTOMER_AUTH {
        number CUST_AUTH_ID PK
        varchar2 CUST_CODE FK
        varchar2 EMAIL UK
        varchar2 MOBILE
        varchar2 PASSWORD_HASH
        varchar2 FULL_NAME
        varchar2 KYC_STATUS
        char OTP_VERIFIED_YN
        varchar2 STATUS
        varchar2 TENANT_ID
    }

    T_PORTAL_OTP {
        number OTP_ID PK
        varchar2 CHANNEL
        varchar2 DESTINATION
        varchar2 PURPOSE
        varchar2 OTP_CODE
        date EXPIRES_AT
        char VERIFIED_YN
    }

    T_PORTAL_SERVICE_REQUEST {
        number SR_ID PK
        varchar2 SR_NO UK
        varchar2 PORTAL_TYPE
        number CUST_AUTH_ID FK
        number ORG_ID FK
        varchar2 POL_NO
        varchar2 SR_TYPE
        varchar2 STATUS
    }

    T_PORTAL_NOTIFICATION {
        number NOTIF_ID PK
        varchar2 PORTAL_TYPE
        varchar2 RECIPIENT_ID
        varchar2 TITLE
        varchar2 CATEGORY
        char IS_READ_YN
    }
```

---

## 4. Database Table Design

### 4.1 Audit of Existing Oracle 19c Schema (`KINS`)
The inspection of `KINS@localhost:1521/ORCL` confirmed **73 tables**, **59 sequences**, and **7 valid PL/SQL packages**:

| Domain | Existing Tables Reused | Existing Sequences / PL/SQL Packages |
|---|---|---|
| **Auth, RBAC & Menus** | `MTBL_USER`, `MTBL_MENU`, `STBL_CODE`, `STBL_SYS_PARAM`, `T_SYSTEM_AUDIT_LOG` | `SEQ_SYSTEM_AUDIT_ID`, `PKG_AUDIT` |
| **Customer Master** | `MTBL_CUSTOMER` (already has `PORTAL_LOGIN_ID`, `PORTAL_USER_ID`) | Customer code generator |
| **Product & Rating Factory** | `MTBL_PRODUCT`, `MTBL_COVER`, `MTBL_PROD_COVER`, `M_LIFE_TARIFF_HEAD`, `M_LIFE_TARIFF_DETAIL`, `M_LIFE_TARIFF_PARAM`, `MTBL_IL_MEDICAL_GRID` | `PKG_TARIFF`, `PKG_PROPOSAL_TARIFF` |
| **Individual Life NB & Policy** | `TBL_PROSPECTS`, `T_PROPOSAL_*` (8 tables), `T_POLICY_*` (8 tables), `T_POLICY_ENDORSEMENT` | `SEQ_PROP_ID`, `SEQ_POL_ID`, `PKG_POLICY_ENDORSEMENT` |
| **Group Life** | `T_GL_QUOTE_*` (4 tables), `T_GL_POLICY_*` (4 tables), `T_GL_EOI_DOCUMENT` | `SEQ_GL_QUOTE_ID`, `SEQ_GL_POL_ID`, `SEQ_GL_MEMBER_ID` |
| **Billing, Payroll & Servicing** | `T_POLICY_PREMIUM_RECEIPT`, `T_POLICY_PREMIUM_SCHEDULE`, `T_PAYROLL_BULK_*`, `T_POLICY_SURRENDER`, `T_POLICY_LAPSE`, `T_POLICY_MATURITY`, `T_POLICY_PAIDUP`, `T_POLICY_LOAN*`, `T_GL_JOURNAL_ENTRY` | `SEQ_RECEIPT_ID`, `SEQ_VOUCHER_ID`, `SEQ_SURRENDER_ID`, `SEQ_LAPSE_ID`, `SEQ_MATURITY_ID`, `SEQ_PAIDUP_ID`, `SEQ_LOAN_ID` |
| **Claims, Commission & RI** | `T_CLAIM_*` (5 tables), `T_COMM_*` (4 tables), `T_POLICY_COMMISSION*`, `T_RI_*` (4 tables) | `PKG_CLAIMS`, `PKG_COMMISSION`, `PKG_REINSURANCE` |
| **Workflow & Reports** | `MTBL_WORKFLOW_*` (3 tables), `TTBL_WORKFLOW_LOG`, `T_REPORT_AUDIT_LOG` | `SEQ_WFL_ID`, `SEQ_WFLOG_ID`, `SEQ_REPORT_AUDIT_ID` |

### 4.2 New Portal Foundation Tables (Phase 1 — `database/portal_b2b_b2c_phase1.sql`)

| Table Name | Primary Key & Sequence | Purpose | Key Indexes & FKs |
|---|---|---|---|
| `T_PORTAL_ORGANIZATION` | `ORG_ID` (`SEQ_PORTAL_ORG_ID`) | B2B Partners (Agent, Broker, Corporate Agent, Bancassurance, Financial Advisor, Aggregator, TPA, Corporate Policyholder) | `UK_PORTAL_ORG_CODE`, `IDX_PORTAL_ORG_STATUS`, FK → `T_COMM_INTERMEDIARY` |
| `T_PORTAL_ORG_BRANCH` | `BRANCH_ID` (`SEQ_PORTAL_BRANCH_ID`) | Partner branch offices per organization | FK `ORG_ID` → `T_PORTAL_ORGANIZATION` |
| `T_PORTAL_ORG_PRODUCT` | `ORG_PROD_ID` (`SEQ_PORTAL_ORG_PROD_ID`) | Product access permissions per B2B organization | FK `ORG_ID`, `PROD_CODE` |
| `T_PORTAL_CUSTOMER_AUTH` | `CUST_AUTH_ID` (`SEQ_PORTAL_CUST_AUTH_ID`) | B2C customer credentials, KYC status, OTP verification, linked `CUST_CODE` / email / mobile | `UK_PORTAL_CUST_EMAIL`, `IDX_PORTAL_CUST_MOBILE` |
| `T_PORTAL_OTP` | `OTP_ID` (`SEQ_PORTAL_OTP_ID`) | Time-bound OTP verification tokens for registration, login & servicing | `IDX_PORTAL_OTP_DEST` |
| `T_PORTAL_SERVICE_REQUEST` | `SR_ID` (`SEQ_PORTAL_SR_ID`) | B2C/B2B service requests (Address/Contact Change, Nominee Change, Fund Switch, Partial Withdrawal, Surrender, Endorsement) | `UK_PORTAL_SR_NO`, `IDX_PORTAL_SR_POL` |
| `T_PORTAL_SUPPORT_TICKET` | `TICKET_ID` (`SEQ_PORTAL_TICKET_ID`) | Customer support tickets & complaints with SLA status | `UK_PORTAL_TKT_NO` |
| `T_PORTAL_NOTIFICATION` | `NOTIF_ID` (`SEQ_PORTAL_NOTIF_ID`) | Channel-scoped alerts & notifications | `IDX_PORTAL_NOTIF_RECIP` |
| `MTBL_USER` *(columns added)* | Existing `USER_ID` | Added `PORTAL_TYPE`, `ORG_ID`, `BRANCH_ID`, `EMAIL`, `MOBILE`, `TENANT_ID` | Reuses existing user table without duplication |
| `T_PROPOSAL_INFO` & `T_POLICY_INFO` *(columns added)* | Existing PKs | Added `SOURCE_CHANNEL` (`ADMIN`/`B2B`/`B2C`), `ORG_ID`, `CUST_AUTH_ID` | Enables strict B2B/B2C data isolation |

---

## 5. API Architecture

| Namespace | Auth Guard | Key Endpoints |
|---|---|---|
| **Portal Auth (`/api/portal/auth/*`)** | Public / Portal JWT | `POST /b2c/register`, `POST /b2c/verify-otp`, `POST /b2c/resend-otp`, `POST /b2c/login`, `POST /b2b/register-org`, `POST /b2b/login`, `GET /me`, `POST /logout` |
| **B2C Customer (`/api/portal/b2c/*`)** | `requirePortal('B2C')` | `GET /dashboard`, `GET /profile`, `PUT /profile`, `GET /products`, `POST /calculate-premium`, `GET /policies`, `GET /policies/:polNo`, `GET /payments`, `POST /payments/pay-renewal`, `GET /service-requests`, `POST /service-requests`, `GET /claims`, `POST /claims/intimate`, `GET /tickets`, `POST /tickets`, `GET /notifications` |
| **B2B Partner (`/api/portal/b2b/*`)** | `requirePortal('B2B')` | `GET /dashboard`, `GET /organization`, `GET /branches`, `POST /branches`, `GET /users`, `POST /users`, `GET /products`, `GET /proposals`, `GET /policies`, `GET /commissions`, `GET /claims`, `GET /service-requests`, `POST /service-requests`, `GET /notifications` |
| **Admin Portal Governance (`/api/portal/admin/*`)** | `requirePortal('ADMIN')` | `GET /organizations`, `POST /organizations/:orgId/decision` (Approve/Reject/Suspend), `PUT /organizations/:orgId/products`, `GET /service-requests`, `POST /service-requests/:srNo/decision` |
| **Core Insurance APIs (`/api/*`)** | Existing `authMiddleware` | All 19 existing core routers (`/products`, `/tariff`, `/quotes`, `/proposals`, `/policies`, `/group-life`, `/policy-servicing`, `/endorsements`, `/claims`, `/commissions`, `/reinsurance`, `/reports`, `/workflows`, `/audit`) |

---

## 6. User Role Matrix

| Portal | Role / Partner Type | Data Scope | Core Permissions |
|---|---|---|---|
| **B2C Customer Portal** | `B2C_CUSTOMER` | Own `CUST_AUTH_ID` / matched `EMAIL` / `POL_NO` only | Register/OTP, KYC profile, Product Catalogue & Compare, Premium Calculator, Online Proposal, Nominees, Pay Renewal, Policy Servicing Requests, ULIP Fund Inquiry/Switch, Claims Intimation & Tracking, Support Tickets |
| **B2B Partner Portal** | `AGENT`, `BROKER`, `CORP_AGENT`, `BANCASSURANCE`, `FIN_ADVISOR`, `AGGREGATOR`, `TPA`, `CORP_POLICYHOLDER` | Strictly isolated to own `ORG_ID` / `INTERMEDIARY_ID` | Org Onboarding, Branches & Staff Users, Product Access View, IL & Group Quotations, Proposal Submission, Bulk Employee Enrollment & EOI, Policy Tracking, Endorsement Requests, Claims Intimation, Commission & Reconciliation Statements, Partner Performance Dashboard |
| **B2B Sub-Roles** | `ORG_ADMIN`, `BRANCH_MGR`, `PRODUCER`, `FINANCE_VIEWER` | Within own `ORG_ID` (and `BRANCH_ID` if branch-scoped) | Branch/user admin (`ORG_ADMIN`), sales/quotes/proposals (`PRODUCER`), commission/recon reports (`FINANCE_VIEWER`) |
| **Internal Admin Portal** | `ADMIN` (Super Admin), `PROD_MGR`, `UW` / `UWMGR`, `OPS_MGR`, `POLICY_ADMIN`, `FINANCE`, `CLAIMS_OFFICER`, `RI_OFFICER`, `CSO`, `COMPLIANCE`, `AUDITOR` | Full tenant / enterprise scope | User/Role Admin, Org Approvals, Product & Rating Factory, Underwriting & Workflow Gates, Policy Admin & Servicing, Billing & GL Accounting, Claims, Commissions, Reinsurance, Regulatory Reports & Audit Trail |

---

## 7. Application Navigation Structure

### Portal Gateway (`/portal` & channel tabs on `/login`)
Unified **KINSURE LIFE PLATFORM** entry screen allowing users to launch any of the 3 channels:
1. **B2C Direct Customer Portal** (`/b2c/login` → `/b2c/dashboard`)
   - Overview Dashboard (KPI cards: Active Policies, Total Premium Paid, Upcoming Due, Sum Assured, Pending Service Requests, Recent Transactions)
   - Product Catalogue & Compare
   - Live Premium Calculator (`PKG_TARIFF`)
   - My Policies & Policy Documents
   - Payments & Renewal History
   - Service Requests (Address/Contact, Nominee, ULIP Fund Switch, Surrender/Withdrawal)
   - Claims Intimation & Tracking
   - Support & Complaints
   - Profile & KYC
2. **B2B Distribution Partner Portal** (`/b2b/login` → `/b2b/dashboard`)
   - Partner Performance Dashboard (Total Business, Policies Issued, Pending Proposals, Premium Collected, Commission Payable, Renewals, Claims Summary)
   - Organization & Branch Management
   - Partner Users & Licensing
   - Quotations & Proposals (IL & Group Life)
   - Policies & Endorsement Requests
   - Premium Collection & Bulk Payroll
   - Claims Intimation
   - Commission Statements & Reconciliation
3. **Internal Insurance Administration Portal** (`/login` → `/dashboard`)
   - Preserves all existing Core Admin modules + adds **Administration → Partner Organizations** (`/administration/partner-organizations`) for B2B onboarding approvals & product access configuration.

---

## 8. Development Roadmap

| Phase | Scope | Status |
|---|---|---|
| **Core Pre-Existing Engine** | Oracle 19c `KINS` schema (73 tables, 7 PL/SQL packages), Internal Admin Portal, Product & Rating Factory, IL & Group Life NB, Policy Admin, Policy Servicing (Surrender/Lapse/Maturity/Paid-Up/Loan), Bulk Payroll, Claims, Commission Hierarchy, Reinsurance, Workflow, 9 BI/Regulatory Reports, Full Audit Trail | **Completed & Live** |
| **Phase 1 — Multi-Portal Foundation** | 8-part Architecture Blueprint; Oracle Portal Schema (`T_PORTAL_ORGANIZATION`, `T_PORTAL_ORG_BRANCH`, `T_PORTAL_ORG_PRODUCT`, `T_PORTAL_CUSTOMER_AUTH`, `T_PORTAL_OTP`, `T_PORTAL_SERVICE_REQUEST`, `T_PORTAL_SUPPORT_TICKET`, `T_PORTAL_NOTIFICATION`); Channel-Aware JWT & Data Isolation Middleware; B2C Registration/OTP/Login; B2B Org Registration/Login; Live Oracle-Backed B2C & B2B Dashboards; Admin Org Approval Console; 3-Portal UI Shell & Gateway | **Implementing Now** |
| **Phase 2 — Distribution & B2C Self-Service** | B2C Product Comparison, Online Proposal Submission, KYC Document Upload, Mock Payment Gateway Checkout, Policy Document Download, ULIP Fund Value & Switching; B2B Branch/User CRUD, Product Access Config, Partner IL/GL Quotation & Proposal Submission, Bulk Employee Upload & EOI | **Next** |
| **Phase 3 — Portal Servicing, Claims & Analytics** | B2C/B2B End-to-End Service Request Approval Routing into Core Endorsements/Surrenders, Self-Service Claims Intimation with Doc Upload, B2B Commission & Reconciliation Exports (Excel/PDF), Multi-Tenant Country/Currency Settings | **Planned** |
