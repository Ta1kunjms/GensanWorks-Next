# GensanWorks Rev 9 — Chapter 3 Paste-Ready Changes

**How to use this file**
- Work top to bottom. Each block says **KEEP**, **REPLACE**, **DELETE**, or **MOVE**.
- **REPLACE** = select the old text under that heading (up to the next heading or the next item named) and paste the new text.
- **MOVE** = cut the table (title + table + note) and paste it into the new appendix named. Then paste the short sentence given in its place.
- Do the moves first, then renumber using the **Table Renumbering Map** in Part B, then fix the List of Tables and List of Figures in Part C.
- Nothing new is claimed here. All text is shortened from your Rev 9 wording.

---

# PART A — SECTION-BY-SECTION

---

## CHAPTER 3 opening (before §3.1)

**REPLACE** the first paragraph (“This chapter describes the research design…”) with:

> This chapter describes the research design and development methodology used to construct and evaluate GensanWorks. The study employs a developmental–descriptive research design (Creswell & Creswell, 2018): the developmental component covered the iterative design, construction, and developer-level testing of the prototype using Scrumban (Akhbar & Iqbal, 2016; Sommerville, 2016), and the descriptive–evaluative component will operationalize SO7 through a TAM-based acceptance evaluation of a purposive target sample of 50 participants, described in Section 3.7.1.

**DELETE** the four bullets (Backlog Stage, Sprint 1, Sprint 2, Sprint 3) and the sentence after them (“Each stage is supported by a Gantt chart…”). Section 3.3 already lists these.

**KEEP** Figure 3, its caption, and its note.

**KEEP** the paragraph “Figure 3 presents the Scrumban development process…”.

---

## 3.1 Project Design

**REPLACE** the whole paragraph with:

> The developmental component encompassed the systematic design, construction, and iterative developer-level testing of GensanWorks as a functional web-based prototype, following the Scrumban methodology described in Section 3.2. The descriptive–evaluative component will involve role-appropriate prototype-testing tasks and a TAM-based acceptance survey producing mean scores and standard deviations for Perceived Usefulness (PU) and Perceived Ease of Use (PEOU), reported for the pooled pilot sample and descriptively by respondent group (Davis, 1989). The pilot data will not be used to test causal TAM relationships, infer population-level acceptance, or establish actual hiring or placement outcomes.

---

## 3.2 Project Method

**KEEP** paragraphs 1–3.

**DELETE** paragraph 4 (“As illustrated in Figure 3, the adopted process began…”). It repeats the Figure 3 paragraph. Optional: keep only its last sentence and add it to the end of paragraph 3:

> The operational application of the backlog, sprint planning, work-in-progress management, continuous delivery, and retrospectives is described in Sections 3.4 through 3.7.

---

## 3.3 Project Schedule

**REPLACE** the paragraph with:

> Figure 4 presents the overall project schedule of GensanWorks, organized into a Backlog Stage and three development sprints in alignment with the Scrumban methodology (GeeksforGeeks, 2023). The Backlog Stage covered problem identification, preliminary PESO consultation, proposal preparation, adviser consultation, and feasibility assessment. Sprint 1 covered Chapters 1 and 2, the literature and technology review, and requirements consolidation. Sprint 2 covered methodology selection and system design modeling. Sprint 3 covers implementation, functional testing, debugging, and technical deployment on Vercel, followed by the controlled pilot evaluation and final revisions.

**KEEP** Figure 4. (Redraw the bars from your real Gantt image if not yet done.)

---

## 3.4 Backlog Stage

**KEEP** the paragraph and Figure 5.

### 3.4.1 Data Gathering and Project Proposal Development
**KEEP** as is (it holds your consultation dates — panel will ask).

### 3.4.2 Project Feasibility Assessment
**KEEP** as is.

#### 3.4.2.1 Hardware Requirements
**KEEP** paragraph and Table 15.

#### 3.4.2.2 Software Specifications for System Requirements
**REPLACE** Table 16 (keep the caption *Software Requirements*) with this shorter table:

| Software | Purpose in GensanWorks |
| --- | --- |
| Next.js (v15.5.14) | Core full-stack web framework (pages, routing, API routes) |
| TypeScript (v5.9.3) | Type-safe language used across the codebase |
| Tailwind CSS | Utility-first styling for all role interfaces |
| Supabase (PostgreSQL) | Primary database, file storage, and real-time channels |
| Supabase Auth | Registration, login, and JWT sessions; identity and role used for server-side RBAC checks |
| Resend | Transactional email (account verification and password reset) |
| Groq API | Stage 2 LLM match explanations (SO3b); models specified in Section 3.9.6.2 |
| OpenAI text-embedding-3-small | 1,536-dimension embeddings for vacancy-description relevance (f8) in Stage 1 (SO3a) |
| Qwen2.5:7b via Ollama + Cloudflare Tunnel | Local development only; not called by the deployed prototype |
| Recharts | LMI dashboard charts (SO5) |
| qrcode and @react-pdf/renderer | QR codes and printable PDF referral slips (SO4) |
| Vercel | Cloud hosting and continuous deployment |
| Socket.IO / Server-Sent Events | Live notifications (SSE fallback on the serverless host) |
| Zod | Server-side validation of form inputs and request payloads |
| Playwright | Automated end-to-end browser tests |
| PostHog | Product analytics during the prototype evaluation |

**KEEP** the table note.

**MOVE** Table 17 *Tasks for Backlog Stage* (title, table, note) → **Appendix P, Table P1**. Put nothing in its place.

---

## 3.5 Sprint Planning and Development

**REPLACE** both paragraphs with:

> Guided by Scrumban, the proponents organized GensanWorks into three time-bounded sprints: Sprint 1 for documentation and requirements consolidation, Sprint 2 for methodology and system design, and Sprint 3 for development, testing, deployment, and pilot evaluation. At the start of each sprint, the proponents defined sprint goals, assigned responsibilities, and set target completion dates, and tracked tasks on a Notion Kanban board with To Do, In Progress, and Done columns. Figures 6 and 7 present the Gantt charts for Sprints 1 and 2; the Sprint 3 Gantt chart is presented in Section 3.5.9. Task assignments for every stage are listed in Appendix P.

*(This removes the early mention of “Figure 22”, which broke figure order.)*

**KEEP** Figure 6.

### 3.5.1 Sprint 1—Documentation and Requirements Consolidation
**REPLACE** the three paragraphs and the sentence “Table 18 presents…” with:

> Sprint 1 focused on documentation and requirements consolidation: preparing and revising Chapters 1 and 2, reviewing related literature and technologies, and consolidating initial system requirements. The literature review drew on peer-reviewed studies, institutional reports, and government publications, and the related-technology analysis identified gaps in localized labor-market analytics, referral tracking, digital employment workflows, and AI-assisted matching. Requirements from the preliminary PESO consultation and the literature were consolidated, and adviser feedback was incorporated through iterative revision. Sprint 1 produced the documentation and requirements baseline that guided Sprint 2 design and Sprint 3 development.

**MOVE** Table 18 → **Appendix P, Table P2**.

### 3.5.2 Sprint 2—Methodology, System Design, and Prototyping
**REPLACE** both paragraphs with:

> Sprint 2 began with the formal selection of Scrumban (Section 3.2), followed by the system design models presented in Sections 3.5.3 to 3.5.8: use case diagrams, data flow diagrams, activity diagrams, the entity-relationship diagram, matching-engine specifications, and user interface design. These models translated the Sprint 1 requirements into the technical blueprints used in Sprint 3. Figure 7 presents the Gantt chart for Sprint 2.

**KEEP** Figure 7.

### 3.5.3 Use Case Diagram
**KEEP** paragraph 1.

**REPLACE** paragraph 2 (“The diagram is organized into five functional clusters…”) and paragraph 3 with:

> The diagram is organized into five functional clusters: Authentication and Security (registration, optional email verification, password reset, and login), Job Discovery (browsing and searching jobs), Job Seeker Operations (profile management, applications, and status tracking), Employer Operations (company profile, job postings, applicant review, and analytics), and Administrative Operations (account management, access-request approval, analytics, and data export). Individual diagrams for each actor are presented in Sections 3.5.4 to 3.5.7, and the description of every use case is listed in Appendix L.

**KEEP** Figure 8 and its note.

### 3.5.4 Use Case Diagram for Guest Users
**REPLACE** both paragraphs with:

> Figure 9 presents the use cases of the Guest (unauthenticated) actor. Guests can view the public landing page sections, browse and search public job listings, choose a role for registration, open the Job Seeker and Employer login pages, and request a password reset. Guests cannot apply for jobs, receive referrals, view AI match reports, or use any authenticated feature. The description of each Guest use case is given in Table L1 (Appendix L).

**KEEP** Figure 9.

**MOVE** Table 19 → **Appendix L, Table L1**.

### 3.5.5 Use Case Diagram for Job Seeker Users
**REPLACE** both paragraphs with:

> Figure 10 presents the use cases of the Job Seeker actor across five areas: account and session management; personal profile management (education, work experience, skills, licenses, and job preferences); job discovery and application (browsing, searching, filtering, applying, and saving jobs); referral slip management (viewing, downloading, and tracking PESO-issued slips); and messages and notifications. The description of each Job Seeker use case is given in Table L2 (Appendix L).

**KEEP** Figure 10 (both panels) and its note. In the note, change “Descriptions of all Job Seeker use cases are provided in Table 20.” → “…are provided in Table L2 (Appendix L).”

**MOVE** Table 20 → **Appendix L, Table L2**.

### 3.5.6 Use Case Diagram for Employers
**REPLACE** the three paragraphs with:

> Figure 11 presents the use cases of the Employer actor, available after the PESO Administrator approves the employer’s account. They cover account and session management (including account-deletion requests); establishment profile management (company details, industry codes, compliance documents, and SRS readiness); job posting management; applicant management; and messaging and notifications. Once the PESO Administrator triggers matching for a vacancy, the employer can view, read-only, the ranked candidate list, each candidate’s score breakdown across the five dimensions, strengths and skill gaps, and system-flagged constraint indicators, and can message matched candidates in-app. The description of each Employer use case is given in Table L3 (Appendix L).

**FIX** caption label: “Figure 11a” → “Figure 11”.

**KEEP** Figure 11 (both panels) and its note; in the note change “Table 21” → “Table L3 (Appendix L)”.

**MOVE** Table 21 → **Appendix L, Table L3**.

### 3.5.7 Use Case Diagram for PESO Administrators
**REPLACE** the three paragraphs with:

> Figure 12 presents the use cases of the PESO Administrator actor, the role with the broadest permissions. They cover account and session management with two-step verification; the dashboard and LMI analytics; employer account management (approve, archive, suspend, reactivate, and create); job posting management (approve, reject, and archive); job seeker records and report export; referral management (generate, update, print, and export referral slips); and system administration (error and activity reports, audit logs, and security settings). The PESO Administrator is the only actor authorized to trigger the AI matching engine, which ranks eligible job seekers for a selected vacancy using the deterministic scoring in Section 3.9.6.1 and makes the results visible to the vacancy’s employer (SO3). The description of each PESO Administrator use case is given in Table L4 (Appendix L).

**KEEP** Figure 12 (both panels) and its note.

**MOVE** Table 22 → **Appendix L, Table L4**.

### 3.5.8 System Modeling and Design
**KEEP** paragraph 1.

**DELETE** paragraph 2 (“The proponents developed four categories of design models…”) — it repeats paragraph 1.

**DELETE** the sentence “Table 23 outlines the tasks…”.

**MOVE** Table 23 → **Appendix P, Table P3**.

#### 3.5.8.1 System Architecture and Deployment
**KEEP** as is (Figures 13 and 14).

#### 3.5.8.2 Data Flow Diagrams
**KEEP** the paragraph and Figure 15.

**MOVE INTO THIS SECTION** (cut from 3.5.8.3 and paste here, after Figure 15):
- the paragraph “Figure 16 decomposes the system into six processes…”
- Figure 16, its caption, and its long flow note.

#### 3.5.8.3 Activity Diagram
After the move above, this section should contain, in order:
1. The paragraph “This section presents the vacancy-to-referral workflow. Figure 17 presents…”
2. Figure 17 + caption + note
3. The paragraph “Figures 18 and 19 show the registration paths…”
4. Figure 18 — caption: *Activity Diagram of Job Seeker Registration to Application*
5. Figure 19 — **FIX caption** (it is a duplicate now): *Activity Diagram of Employer Registration and Account Approval*
6. **REPLACE** the Figure 19 note with:
   > *Note. Email verification is optional; accounts can sign in before the verification link is used. A new employer account remains pending until approved by the PESO Administrator.*

   (Your Rev 9 note says “there is no email-verification step,” which contradicts Table 42 and your sign-up flow, which sends a verification email.)

**FIX** formatting: the Figure 18 and 19 captions are styled as Heading 4 (they show up in the TOC). Change them to your normal italic caption style.

#### 3.5.8.4 Database Design and Entity-Relationship Diagram
**KEEP** as is.

#### 3.5.8.5 Two-Stage Matching Engine Specifications (SO3a)
**FIX** the heading style: it is plain text in Rev 9. Apply Heading 4 so it appears in the TOC.

**REPLACE** the paragraph with:

> Stage 1 computes a suitability score from five weighted dimensions—skill alignment (40%), work experience depth and domain relevance (25%), minimum education attainment (5%), field-of-study relevance (10%), and vacancy-description relevance (20%)—transformed through final score = σ(10 × (rawUtility − 0.40)) × 100. Figure 21 summarizes Stage 1 as implemented in the batch ranking route: candidate retrieval and eligibility filtering, de-identification, deterministic scoring, sigmoid calibration, the title-relevance cap, and grade and confidence-band classification, after which the ranked list is stored for PESO Administrator review. The optional LLM-assisted normalization step is shown in gray because it is disabled in the pilot build. The full specification is presented in Section 3.9.6.1.

*(Fixes the wrong “Figure 19” mention.)*

**KEEP** Figure 21; in its note change “(Table 40)” → “(Table 24)”.

#### 3.5.8.6 LLM-Assisted Match Explanation Specifications (SO3b)
**REPLACE** the paragraph with:

> Stage 2 generates a structured explanation for each scored pair after Stage 1 scoring is complete, using de-identified, whitelisted fields only. Figure 22 summarizes the pipeline and its safeguards. Only the PESO Administrator, or an employer for its own vacancy, can request an explanation. The request combines the Stage 1 outputs with whitelisted fields in a grounded prompt sent to the Groq primary model and, on error, to the Groq fallback model. A valid response is parsed and type-checked before it is stored; if both models fail, or if the DISABLE_NARRATIVE switch is on, the system returns the deterministic score alone. The full specification is presented in Section 3.9.6.2.

*(Removes the doubled “Figure 22 … Figure 22 shows Stage 2”.)*

**KEEP** Figure 22.

#### 3.5.8.7 LMI Dashboard Indicators
**KEEP** paragraph, table, and note. This table becomes **Table 17** (see Part B).

#### 3.5.8.8 User Interface Design
**KEEP** as is (Figure 23).

### 3.5.9 Sprint 3—Core Development, Testing, and Deployment
**REPLACE** the four paragraphs and “Figure 22 presents the Gantt chart for Sprint 3…” with:

> Sprint 3 is the longest phase of the project, spanning November 2025 to December 2026. It translates the Sprint 2 blueprints into a developer-tested prototype through eight sequential tasks (GeeksforGeeks, 2023): Build by Feature, System Database Building, System Development and Coding, Functionality Testing, Debugging and Revisions, Deployment, User Testing, and User Feedback Collection, followed by a final round of revisions after the pilot. As of the proposal defense, GensanWorks is deployed on Vercel as a functional prototype available for evaluator and respondent access; any production deployment at PESO–General Santos City is outside the scope of this study. Figure 24 presents the Gantt chart for Sprint 3.

**RENUMBER** the Sprint 3 Gantt chart caption: “Figure 22” → **“Figure 24”** (it is the second Figure 22 in Rev 9).

### 3.5.10 Development and Deployment Process
**REPLACE** paragraphs 1–3 and “Table 25 presents…” with:

> Development followed a Build by Feature approach: authentication, profile management, job posting, referral management, AI matching, and the LMI dashboard were built and verified one module at a time, then integrated across all user roles. After core development, the proponents conducted internal functionality testing against the Sprint 2 use cases (Section 3.9.8). The system will next undergo user testing with the 50 pilot respondents (Section 3.7.1), and the resulting feedback will drive a final round of debugging and revision. For deployment, the prototype was moved from the local environment to Vercel, with Supabase as the managed PostgreSQL database (Vercel, 2024). Table 18 presents the deployment infrastructure.

**KEEP** Table 25 → it becomes **Table 18**.

**REPLACE** the paragraph after the table with:

> Both services operate on free-tier plans that include SSL/HTTPS encryption but impose usage limits and provide no guaranteed availability—acceptable for a controlled pilot but not for production-scale public service. Hosting and database expenditure during the evaluation period is ₱0.00; the only variable cost is usage-based embedding API charges (Table 18).

**DELETE** “Table 26 outlines the tasks…”. **MOVE** Table 26 → **Appendix P, Table P4**.

---

## 3.6 WIP (Work In-Progress) Limits
**REPLACE** both paragraphs with:

> Work-in-progress (WIP) limits restrict the number of tasks actively worked on at one time, reducing multitasking and exposing bottlenecks early (GeeksforGeeks, 2023). Each team member handled one to four tasks at a time depending on complexity, and no more than 12 tasks were allowed in the In Progress column across the team. These thresholds were set from Scrumban guidelines and adjusted to the team’s observed capacity during Sprint 1; formal throughput metrics were not collected.

---

## 3.7 Continuous Delivery
**REPLACE** both paragraphs with:

> Continuous delivery keeps working features consistently developed, tested, and ready for deployment in a steady flow rather than in large, infrequent releases (GeeksforGeeks, 2023). The source code was maintained in a GitHub repository using a trunk-based workflow, with changes committed to the main branch and validated through automated continuous-integration checks; each push triggered an automatic Vercel build and deployment, so a working build was always available for testing and adviser review. During the pilot, the deployed version will be frozen and tagged in GitHub, and only logged critical defect fixes will be deployed, so that TAM and usability results can be interpreted against a known system version.

### 3.7.1 TAM-Based Stakeholder Acceptance Evaluation
**REPLACE** paragraph 1 with:

> Stakeholder acceptance will be evaluated through usability and acceptability testing with a purposive sample from three respondent groups (Creswell & Creswell, 2018; Davis, 1989): approximately 30 job seekers, approximately 15 employers recruited through PESO’s accredited employer network, and all PESO staff directly involved in employment facilitation, referral processing, or LMI reporting (up to five; total enumeration). Testing covers registration, profile management, vacancy posting, job application and tracking, referral slip generation, AI match report viewing, and LMI dashboard access. Table 19 presents the inclusion criteria and evaluation tasks for each group.

**KEEP** Table 27 → becomes **Table 19**.

**KEEP** the paragraph “Participants will be provided with a role-specific quick guide…”.

**REPLACE** the paragraph “The questionnaire employs a 5-point Likert scale…” with:

> The questionnaire uses a 5-point Likert scale from 1 (Strongly Disagree) to 5 (Strongly Agree) (Likert, 1932) and is organized into nine constructs: PU, PEOU, six external variables (EV1–EV6), and Behavioral Intention to Use (BI). PU and PEOU items were adapted from Davis (1989, p. 340) and BI items from Venkatesh et al. (2012); EV1–EV6 items were developed by the proponents from the sources listed in Table 21. The prototype will be considered acceptable at the pilot level if mean PU and PEOU scores are at least 4.00—the lower bound of the Agree/Acceptable band in Table 20—for the pooled sample and for the job seeker and employer groups; PESO staff results (n ≤ 5) will be reported descriptively and in aggregate. Open-ended feedback will be analyzed through thematic analysis (Creswell & Creswell, 2018).

**REPLACE** the paragraph “In addition to TAM-based acceptance evaluation…” with:

> Technical quality is assessed against seven of the nine ISO/IEC 25010:2023 product-quality characteristics (International Organization for Standardization, 2023), mapped in Table 23. Functional suitability, reliability, security, flexibility, and maintainability were assessed during developer testing (Section 3.9); interaction capability and performance efficiency will be assessed during the pilot.

**KEEP** Table 28 → becomes **Table 20** (keep its note).

**KEEP** “Table 29 presents a summary…” → change to “Table 21 presents…”, and **KEEP** Table 29 → becomes **Table 21**.

**In the Table 21 note, REPLACE** “(Tables 30–32)” → “(Appendix M)”.

**DELETE** everything from “Tables 30, 31, and 32 present the TAM-based questionnaire items…” through the end of Table 32 (the three intro paragraphs and the three questionnaire tables).

**PASTE in their place:**

> The complete questionnaires for job seekers (28 items), employers (31 items), and PESO staff (40 items), with their demographic items, are provided in Appendix M.

**MOVE** Tables 30, 31, 32 → **Appendix M, Tables M1, M2, M3**. Add your EV1–EV6 items there when Claude Code finishes them.

**DELETE** “Table 33 shows the specific responsibilities…”. **MOVE** Table 33 → **Appendix P, Table P5**.

### 3.7.2 Retrospectives
**REPLACE** with:

> The team held a retrospective at the end of each sprint to discuss process issues, bottlenecks, and action plans for the next cycle (GeeksforGeeks, 2023). For example, the Sprint 3 retrospective found that the matching engine returned inconsistent scores when skill descriptions used informal phrasing or abbreviations; the team added a text-normalization step before embedding generation and two extra testing sessions to confirm score consistency before user testing.

### 3.7.3 Quality Assurance and Workflow Management
**REPLACE** the subheading “User Onboarding and Digital Readiness Support”, its intro paragraph, the four bullets, and the paragraph after them with:

> To address P5 (limited digital readiness), the following onboarding features are planned for completion before the pilot; at the time of this revision, in-app help pages exist and the rest are in preparation: a skippable guided walkthrough on first login for job seekers and employers; contextual help prompts on key form fields such as skill tagging, work history, and vacancy requirements; demo accounts for all three roles that use synthetic data only; and role-specific quick guides (Appendix J). Their effect is reflected in the PEOU results of SO7 (Davis, 1989).

**REPLACE** the last two paragraphs (“Quality Assurance (QA) was integrated…” and “Workflow management was maintained…”) with:

> Quality assurance ran throughout development rather than only at the end (Sommerville, 2016), through routine code reviews, functionality checks, and debugging sessions. The Kanban board and WIP limits kept every task visible, and a feature was marked Done only after it passed its functionality checks (GeeksforGeeks, 2023).

### 3.7.4 Daily Standup
**REPLACE** both paragraphs and “Table 34 outlines…” with:

> The proponents met daily to report progress, set priorities for the next 24 hours, flag tasks at risk of delay, and raise blockers for collaborative resolution, keeping the project aligned with the Scrumban workflow and sprint goals.

**MOVE** Table 34 → **Appendix P, Table P6**.

---

## 3.8 Data Privacy and Security
**KEEP** intro paragraph.

### 3.8.1 User Consent and Privacy Notice
**KEEP** as is.

### 3.8.2 Data Minimization
**KEEP** paragraph 1.

**REPLACE** the sentence “The personal data collected and processed by GensanWorks… Table 35 presents…” with:

> The complete data collection, access, retention, sharing, and disposal framework for each data category—job seeker and employer profiles, vacancies, referrals, AI matching scores and logs, LLM explanation outputs, audit logs, and TAM survey responses—is presented in Table N1 (Appendix N).

**MOVE** Table 35 + its note → **Appendix N, Table N1**.

### 3.8.3 Role-Based Access Control (RBAC)
**KEEP** both paragraphs; change “Table 36” → **“Table 22”** (twice).

**KEEP** Table 36 → becomes **Table 22**.

### 3.8.4 Security Measures
**KEEP** the bullets and final paragraph.

**FIX** the last bullet: “as described in Section 3.8.3 and Table 38.” → “as described in Section 3.8.3 and **Table 22**.” (Rev 9 points to the unit-test table by mistake.)

### 3.8.5 Data Retention and Sharing
**REPLACE** with:

> User account data are retained while the account is active; accounts inactive for one year are flagged for review and may be archived or anonymized under PESO–General Santos City’s administrative procedures, a manual process during the pilot (automated enforcement is a post-capstone enhancement). Aggregated, anonymized LMI data may be shared with PESO administrators, DOLE regional offices, and academic researchers in compliance with RA 10173; no personally identifiable information, TIN, birth date, civil status, disability-related information, 4Ps status, or OFW status appears in shared reports or is sent to external AI processors. Education, field-of-study, and license fields reach OpenAI and Groq only in de-identified, whitelisted form (Section 3.9.6.2). Account deletion becomes due after a seven-day waiting period and is then processed by a PESO Administrator; direct identifiers are anonymized after the pilot retention period, while non-identifying aggregate and audit records are preserved.

### 3.8.6 Non-Discrimination Safeguards in AI-Assisted Matching
**REPLACE** paragraphs 2 and 3 (“Some personal and demographic information…” and “The system also preserves human oversight…”) with one paragraph:

> Where such attributes are collected for registration or PESO reporting, they are removed by the de-identification and field-whitelisting controls before any data reach the scoring or explanation pipeline. Scores and explanations remain decision-support outputs: PESO administrators decide referrals and employers decide hiring, reducing the risk of automated discriminatory decisions.

**KEEP** paragraphs 1 and 4.

### 3.8.7 Breach Response
**KEEP** as is.

---

## 3.9 Testing Plan
**REPLACE** paragraphs 1 and 2 with:

> Testing followed a bottom-up strategy (Sommerville, 2016) across seven phases: unit, integration, RBAC, security, browser and device compatibility, AI matching validation, and usability testing. The first six were conducted by the proponents during development; usability testing will be conducted with pilot participants (Section 3.7.1). Automated regression tests were also maintained for the matching subsystem. Table 23 maps these activities to the ISO/IEC 25010:2023 quality characteristics and their prototype-level acceptance criteria.

**KEEP** Table 37 → becomes **Table 23** (keep note).

### 3.9.1 Unit Testing
**KEEP** the paragraph. **REPLACE** “Table 38 presents sample unit test cases…” with:

> Sample unit test cases are listed in Table O1 (Appendix O).

**MOVE** Table 38 + note → **Appendix O, Table O1**.

### 3.9.2 Integration Testing
**KEEP**. Fix heading level: it is styled “##” (Heading 2) — make it Heading 3 like 3.9.1. Do the same for 3.9.3, 3.9.4, 3.9.5, 3.9.6, 3.9.7, 3.9.8, 3.9.9.

### 3.9.3 Role-Based Access Control (RBAC) Testing
**KEEP** paragraph; change “(Table 36)” → “(Table 22)”. Add at the end:

> Sample RBAC test cases are listed in Table O2 (Appendix O).

**MOVE** Table 39 + note → **Appendix O, Table O2**.

### 3.9.4 Security Testing / 3.9.5 Browser and Device Compatibility Testing
**KEEP** both.

### 3.9.6 AI Matching Engine Specifications and Validation (SO3)
**KEEP** intro paragraph.

#### 3.9.6.1 Two-Stage Semantic Matching Engine Specifications (SO3a)
**KEEP** all text, both formulas, Table 40 and Table 41.
- “Table 40” → **“Table 24”** (in text and caption)
- “Table 41” → **“Table 25”** (in text and caption)

#### 3.9.6.2 LLM-Assisted Match Explanation Specifications (SO3b)
**REPLACE** the first paragraph with:

> Stage 2 generates structured, human-readable explanations for each scored pair through a two-model Groq cascade with score-only fallback. Each explanation presents verified match strengths together with at least one constructive growth area or job-relevant gap; gaps are stated more directly for lower-scoring matches or when minimum education is not met. Stage 2 runs only after Stage 1 is complete and does not change the score, grade, confidence band, or referral decision; no LLM step contributes to Stage 1 scoring in the pilot build. Final referral approval remains with the PESO Administrator and hiring decisions with employers.

**KEEP** “LLM Provider Cascade” and its three bullets. **DELETE** the sentence after them (“The cascade is implemented as a sequential try-catch chain…”) — the bullets already say this.

**REPLACE** “Input Structure and PII De-identification” (two paragraphs) with:

> **Input Structure and PII De-identification.** Before prompt construction, a de-identification layer removes name, email, phone number, house number, barangay, government identification, religious affiliation, civil status, disability-related information, and OFW or 4Ps attributes, and generalizes school names into broad categories. The prompt is built only from whitelisted, typed fields: the Stage 1 dimension outputs, profile-completeness and logistics flags, final score, grade, confidence band, vacancy requirements, and a de-identified summary of skills, experience, and education. The LLM cannot calculate or alter the score.

**REPLACE** “Output Schema and Hallucination Safeguards” first paragraph with:

> **Output Schema and Hallucination Safeguards.** The LLM returns a JSON object with headline, narrative, summary, strengths, concerns, logistics_note, data_quality_note, recommendation, and model fields. The following safeguards reduce hallucination and privacy risks:

**REPLACE** the seven safeguard bullets with:

> - **JSON-object mode** on both Groq models for predictable parsing.
> - **Temperature 0.1** to reduce variation.
> - **Typed output coercion:** invalid or missing fields are replaced with safe defaults.
> - **De-identified, whitelisted inputs** only.
> - **Grounding constraint:** the system prompt forbids certifications, licenses, skills, or experience absent from the input.
> - **Balanced explanation:** at least one verified strength (where any exist) and one growth area or concern.
> - **Human review and disable control:** outputs remain advisory, and DISABLE_NARRATIVE=true switches to score-only operation.

**KEEP** the last paragraph (“The hallucination safeguard test validates…”).

#### 3.9.6.3 Prototype-Level AI Matching Validation
**KEEP** as is (your 18 pairs / 20 runs / model re-run note — panel will ask).

### 3.9.7 Usability Testing
**KEEP**; change “Table 37” → “Table 23”.

### 3.9.8 Functionality Testing Summary
**REPLACE** paragraph with:

> After the six developer-level phases, the proponents ran a consolidated functionality testing pass in a controlled development environment. All ten core modules—registration, profile management, vacancy management, AI matching, LLM explanation, referral management, LMI dashboard, RBAC enforcement, security controls, and cross-device compatibility—met their acceptance criteria in developer testing (Table O3, Appendix O). These results reflect developer verification only and will be re-verified with users during the pilot (Section 3.7.1).

**MOVE** Table 42 + note → **Appendix O, Table O3**.

### 3.9.9 Automated Regression Testing
**KEEP** as is. **FIX**: add the missing period at the end of “…recorded 40 test items, 40 passed, and 0 failed (Appendix C, Section C.1)”.

---

## 3.10 Baseline and Post-Pilot Workflow Measurement
**KEEP** both paragraphs.

### 3.10.1 Baseline Indicators
**KEEP**; change “Table 43” → **“Table 26”** (text and caption).

### 3.10.2 Post-Pilot Measurement
**KEEP** paragraph 1.

**REPLACE** paragraph 2 with:

> The baseline and post-pilot comparison will be reported descriptively in Chapter 4 alongside the TAM results. No percentage-reduction target is used as a pass/fail criterion. Given the 50-respondent, single-pilot scope, the comparison is a formative indication of operational improvement at the prototype level, not a measure of large-scale deployment outcomes (Creswell & Creswell, 2018).

### 3.10.3 Statistical Treatment of Data
**KEEP**. Fix references:
- “Table 28” → **“Table 20”**
- “as specified in the note to Table 39” → “as specified in the note to **Table 21**” (Rev 9 points to the RBAC test table by mistake)
- “(Table 43)” → **“(Table 26)”**

---

## 3.11 Ethical Considerations
**KEEP** intro, 3.11.1, 3.11.2, 3.11.3, 3.11.8.

**MERGE** 3.11.4, 3.11.5, 3.11.6, 3.11.7 into one subsection. Delete those four headings and their text, and paste:

### 3.11.4 Protection of Participant Data and Human Oversight
> Data minimization follows Section 3.8.2. No biometric or financial data will be collected in the pilot; a TIN, where the form requires it, may be entered voluntarily or as a placeholder, is visible only to the PESO Administrator, and will be deleted at the end of the evaluation unless the participant keeps an active account. Education and age data entered during testing will likewise not be retained beyond the evaluation period. Employers see only the job-relevant, de-identified fields of applicants to their own vacancies and have no access to the job seeker registry or to contact details, government IDs, or exact addresses; they contact candidates only through in-app messaging. PESO administrators access full records under RA 8759, consistent with the lawful-purpose basis of RA 10173. During the pilot, PESO staff will review every AI-assisted referral recommendation before acting on it, and any explanation that introduces a qualification absent from the submitted fields will be logged as a critical hallucination and reported in Chapter 4 (Section 3.8.6).

Then renumber **3.11.8 Research Integrity → 3.11.5**.

---

# PART B — TABLE RENUMBERING MAP (Chapter 3)

After the moves, use Ctrl+H on each **caption and in-text mention**. Do it from the **bottom row up** so you don’t double-change numbers.

| Rev 9 | New | Title |
|---|---|---|
| Table 15 | Table 15 | Hardware Requirements |
| Table 16 | Table 16 | Software Requirements |
| Table 17 | **Table P1** (App. P) | Tasks for Backlog Stage |
| Table 18 | **Table P2** (App. P) | Tasks for Sprint 1 |
| Table 19 | **Table L1** (App. L) | Use Cases of Guest Users |
| Table 20 | **Table L2** (App. L) | Use Cases of Job Seekers |
| Table 21 | **Table L3** (App. L) | Use Cases of Employers |
| Table 22 | **Table L4** (App. L) | Use Cases of PESO Administrators |
| Table 23 | **Table P3** (App. P) | Tasks for Methodology Stage |
| Table 24 | **Table 17** | GensanWorks LMI Dashboard Indicators |
| Table 25 | **Table 18** | Deployment Infrastructure Requirements |
| Table 26 | **Table P4** (App. P) | Tasks for Development and Deployment Stage |
| Table 27 | **Table 19** | Respondent Group Inclusion Criteria and Evaluation Tasks |
| Table 28 | **Table 20** | Scale of Agreement and Acceptance |
| Table 29 | **Table 21** | TAM Instrument Summary |
| Table 30 | **Table M1** (App. M) | Questionnaire for Job Seekers |
| Table 31 | **Table M2** (App. M) | Questionnaire for Employers |
| Table 32 | **Table M3** (App. M) | Questionnaire for PESO Staff |
| Table 33 | **Table P5** (App. P) | Tasks for Continuous Delivery |
| Table 34 | **Table P6** (App. P) | Tasks for Daily Standup |
| Table 35 | **Table N1** (App. N) | Data Lifecycle and Privacy Management Framework |
| Table 36 | **Table 22** | Access Control Matrix |
| Table 37 | **Table 23** | Mapping of Testing Activities to ISO/IEC 25010:2023 |
| Table 38 | **Table O1** (App. O) | Sample Unit Test Cases |
| Table 39 | **Table O2** (App. O) | Sample RBAC Test Cases |
| Table 40 | **Table 24** | Matching Dimension Weight Justification |
| Table 41 | **Table 25** | Score Grade Classification and Confidence Band Thresholds |
| Table 42 | **Table O3** (App. O) | Functionality Testing Summary |
| Table 43 | **Table 26** | Pre-Pilot Baseline Indicators |

**Mentions outside Chapter 3 that must also change**

| Where | Find | Replace |
|---|---|---|
| §1.2 / SO7 text | “in Table 28” | “in Table 20” |
| §1.2 / SO7 text | “Section 3.7.1 (Tables 30–32)” | “Section 3.7.1 and Appendix M” |
| §1.2 (paragraph on the workflow comparison) | “in Table 43” | “in Table 26” |
| §2.3.6 (table note on job seeker match visibility) | “(Table 36)” | “(Table 22)” |
| §2.3.6 closing paragraph | “(Table 24)” | “(Table 17)” |
| Appendix H | “(Table 30)”, “(Table 31)”, “(Table 32)” | “(Table M1)”, “(Table M2)”, “(Table M3)” |
| Appendix H note | “(Table 29)” | “(Table 21)” |
| Appendix I | “(Table 27, Respondent Group…)” | “(Table 19, Respondent Group…)” |
| Appendix K note | “in Table 43” | “in Table 26” |
| Appendix E intro | “Figure 18 in Chapter 3 shows the core entities” | “Figure 20 in Chapter 3 shows the core entities” |

**New appendices to add after Appendix K (in this order)**

| Appendix | Title | Contents |
|---|---|---|
| L | Use Case Descriptions | Tables L1–L4 |
| M | TAM-Based Questionnaires | Tables M1–M3 (+ EV1–EV6 items) |
| N | Data Lifecycle and Privacy Management Framework | Table N1 |
| O | Developer Test Cases and Functionality Testing Summary | Tables O1–O3 |
| P | Task Assignments per Stage | Tables P1–P6 |

Each appendix starts on a new page: “APPENDIX L” (bold, centered), title on the next line, then the tables. Appendix table captions follow APA: **Table L1** (bold), title on the next line (italic).

---

# PART C — FIGURE FIXES + FRONT MATTER (like your friend’s TOC)

## Figure fixes in Chapter 3

| Rev 9 | Fix |
|---|---|
| Figure 11a | → Figure 11 |
| Figure 16 placed in 3.5.8.3 | Move to end of 3.5.8.2 (after Figure 15) |
| Figure 19 caption = same as Figure 18 | → *Activity Diagram of Employer Registration and Account Approval* |
| Figure 18 and 19 captions styled as Heading 4 | Change to normal caption style |
| §3.5 intro mentions “Figure 22” for Sprint 3 | Removed in the new §3.5 text |
| Second “Figure 22” (Sprint 3 Gantt) | → **Figure 24** |
| §3.5.8.5 says “Figure 19 summarizes Stage 1” | Fixed to Figure 21 in the new text |

## Front matter order

Put these right after the TABLE OF CONTENTS, each starting on a new page, same as your friend’s:

1. TABLE OF CONTENTS
2. **LIST OF TABLES**
3. **LIST OF FIGURES**
4. (LIST OF APPENDICES — optional)
5. CHAPTER 1

Add “LIST OF TABLES”, “LIST OF FIGURES”, and “LIST OF APPENDICES” as lines in the TOC itself.

Fill in page numbers after all edits are done.

### LIST OF TABLES (paste)

| Table | Title | Page |
|---|---|---|
| 1 | Literature Search Protocol Summary for Research Gap Identification | |
| 2 | Problem Validation and System Response Matrix | |
| 3 | Problem–Objective Traceability Matrix | |
| 4 | SDG Alignment Matrix | |
| 5 | RRL Synthesis: Literature Themes, Design Gaps, and GensanWorks System Responses | |
| 6 | Theoretical Propositions: External Variables and Their Expected Effects on PU and PEOU | |
| 7 | PESO Jobs PH | |
| 8 | PhilJobNet | |
| 9 | JobStreet Philippines | |
| 10 | LinkedIn | |
| 11 | MyCareersFuture | |
| 12 | Job Seeker/Applicant-Facing Features Comparison | |
| 13 | Employer-Facing Features Comparison | |
| 14 | Administrator/PESO-Facing Features Comparison | |
| 15 | Hardware Requirements | |
| 16 | Software Requirements | |
| 17 | GensanWorks LMI Dashboard Indicators | |
| 18 | Deployment Infrastructure Requirements | |
| 19 | Respondent Group Inclusion Criteria and Evaluation Tasks | |
| 20 | Scale of Agreement and Acceptance | |
| 21 | TAM Instrument Summary | |
| 22 | Access Control Matrix | |
| 23 | Mapping of Testing Activities to ISO/IEC 25010:2023 Quality Characteristics | |
| 24 | Matching Dimension Weight Justification | |
| 25 | Score Grade Classification and Confidence Band Thresholds | |
| 26 | Pre-Pilot Baseline Indicators | |

### LIST OF FIGURES (paste)

| Figure | Title | Page |
|---|---|---|
| 1 | Adapted Technology Acceptance Model (TAM) Theoretical Framework for GensanWorks | |
| 2 | Conceptual Framework of the Study (Input–Process–Output Model) | |
| 3 | Scrumban Development Process Adopted for GensanWorks | |
| 4 | Project Schedule Gantt Chart | |
| 5 | Gantt Chart for the Backlog Stage | |
| 6 | Gantt Chart for Sprint 1: Documentation and Requirements Consolidation | |
| 7 | Gantt Chart for Sprint 2: Methodology, System Design, and Prototyping | |
| 8 | Consolidated Use Case Diagram for GensanWorks | |
| 9 | Use Case Diagram for Guest Users | |
| 10 | Use Case Diagram for Job Seeker Users | |
| 11 | Use Case Diagram for Employers | |
| 12 | Use Case Diagram for PESO Administrators | |
| 13 | System Architecture of GensanWorks | |
| 14 | Deployment Diagram of GensanWorks | |
| 15 | Context Diagram (Level 0 Data Flow Diagram) of GensanWorks | |
| 16 | Level-1 Data Flow Diagram of GensanWorks | |
| 17 | Activity Diagram of the Vacancy-to-Referral Workflow | |
| 18 | Activity Diagram of Job Seeker Registration to Application | |
| 19 | Activity Diagram of Employer Registration and Account Approval | |
| 20 | Entity-Relationship Diagram of the Core GensanWorks Entities | |
| 21 | Two-Stage AI-Assisted Matching Pipeline | |
| 22 | LLM-Assisted Match Explanation Pipeline and Safeguards | |
| 23 | AI Match Report with Score Breakdown and Explanation (Synthetic Data) | |
| 24 | Gantt Chart for Sprint 3: Core Development, Testing, Deployment, and Pilot Evaluation | |

### LIST OF APPENDICES (optional, paste)

| Appendix | Title |
|---|---|
| A | PESO–General Santos City Problem Validation Instruments and Consultation Summary |
| A-2 | Documents Reviewed During the PESO Consultation Period |
| B | LLM Hallucination and Explanation-Grounding Test Documentation |
| C | Automated Regression Test Documentation |
| D | Annotated Screenshots of the Prototype (Synthetic Data) |
| E | Entity-Relationship Diagram and Data Dictionary |
| F | Institutional Correspondence and Approvals |
| G | Informed Consent Form (Draft) and Privacy Notice |
| H | Content-Validity Rating Form for the TAM Questionnaire |
| I | Pilot Task Scenarios and Observation Sheet |
| J | User Quick Guides |
| K | Baseline and Post-Pilot Data Sheet |
| L | Use Case Descriptions |
| M | TAM-Based Questionnaires |
| N | Data Lifecycle and Privacy Management Framework |
| O | Developer Test Cases and Functionality Testing Summary |
| P | Task Assignments per Stage |

**Tip:** In Google Docs, if your captions use a consistent style, you can build these lists faster with Insert → Table of contents on a separate heading style — but manual tables like the above are safer for a DIT checking exact titles.

---

# PART D — EXPECTED RESULT

| Area moved/cut | Rev 9 pages (from your TOC) | Est. pages saved |
|---|---|---|
| Use case tables 19–22 → App. L | ~99–118 | 13–15 |
| Questionnaire tables 30–32 → App. M | ~131–146 | 11–12 |
| Data lifecycle Table 35 → App. N | ~150–156 | 4–5 |
| Task tables (6) → App. P | spread | 5–6 |
| Test tables 38, 39, 42 → App. O | ~165–175 | 3–4 |
| Software table shortened | ~90–93 | 1–2 |
| Prose condensed (intro, 3.1–3.3, 3.5.x, 3.6–3.7.4, 3.8.5–3.8.6, 3.9.6.2, 3.10.2, 3.11) | — | 8–10 |
| **Total Chapter 3** | **132 pages** | **~45–55 → about 77–87 pages** |

With Chapters 1–2 trims (~15–20 pages), the body should land around **150–160 pages**. Most of what remains is figures and the tables the panel will want to see in the body (weights, grades, access matrix, ISO mapping, baseline).

If you need Chapter 3 shorter still (closer to your friend’s ~60), the next cuts in order would be: move Table 16 Software Requirements to an appendix, move the Figure 16 flow note (F1–F38) to Appendix E, and move §3.8.7 Breach Response to Appendix N.
