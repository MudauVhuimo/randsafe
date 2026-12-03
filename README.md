# Student Budget & Spending Tracker (Project Context & Handoff)

> **Note to Agent:** This file captures the context from our previous conversation so we can pick up seamlessly in this workspace. Replace or evolve this into the public portfolio `README.md` once the project is built.

---

## 1. Background & Goals
- **Builder:** Wits University BSc Computer Science student entering 3rd year (strong background in CS, Applied Maths, and Mobile Computing — 90% in `COMS2013A`).
- **Dual Purpose:**
  1. **Personal utility:** Build an app I will *actually use* to manage student finances, curb impulse spending, and enforce saving.
  2. **Portfolio piece:** Build a standout, real-world GitHub project over the Dec–Jan break for South African graduate tech applications (e.g., BBD, Entelect, Synthesis, AWS, banks).

---

## 2. Core Product Concept
A **Student Budget & Spending Tracker** built around real **South African bank statements (CSV)**:
- **Bank CSV Upload & Parsing:** Import CSV exports from SA banks (e.g., Capitec, FNB, Standard Bank, Nedbank, TymeBank) and normalise them into a clean transaction model.
- **Auto-Categorisation:** Automatically tag transactions (Groceries, Transport, Food/Takeaways, Data/Airtime, Subscriptions, Transfers, etc.) using editable rules (and optional ML/keyword heuristics).
- **Digital Cash Envelopes / "Safe-to-Spend":** Ring-fence savings first (to mimic withdrawing cash so it's harder to overspend) and show a clear daily/weekly safe-to-spend balance.
- **Monthly Limits & Alerts:** Set category budgets and track progress/warnings (using **local notifications** if on iOS).
- **Trends & Visualisations:** Monthly spending breakdown, category trends over time, and savings progress.
- **Recruiter Demo Mode:** Pre-loaded with realistic synthetic SA student transactions so anyone reviewing the portfolio can try the app immediately without uploading their own bank statement.

---

## 3. Platform & iOS Constraints Discussed
- I use an **iPhone** and want to actually use the app myself—I am **not** a fan of web-app Home Screen shortcuts (PWAs).
- I do **not** want to publish to the App Store or pay the $99/year Apple Developer fee right now.
- **Accepted iOS free-tier trade-offs (if building native iOS):**
  - 7-day signing expiry (can be automated over Wi-Fi with **SideStore / AltStore**).
  - 3 sideloaded app slot limit (leaving 2 slots after SideStore/AltStore).
  - **Local notifications** work for reminders/alerts; remote server push notifications (APNs) are not needed for v1.
- **Alternative / Companion option:** A **Web Dashboard + Backend API** (great for CSV uploads and giving recruiters a clickable live URL), optionally paired with a native mobile app sharing the same API.

---

## 4. Engineering & Portfolio Principles
- **AI-assisted, human-owned:** I want to move fast using AI orchestration without falling behind on my Wits workload, **but I must understand every architecture decision, schema, and key code path** so I can confidently defend the project in technical interviews.
- **Real engineering signals:**
  - Real backend + relational database (e.g., PostgreSQL / SQLite)
  - Clean, incremental Git commit history (feature-by-feature, not one giant dump)
  - Automated tests (especially for CSV parsers & categorisation logic)
  - Live deployment + polished final `README.md` with screenshots & architecture diagram

---

## 5. Open Decisions to Confirm First (Start Here)
1. **Laptop OS:** Mac, Windows, or Linux? *(Affects native iOS build workflow.)*
2. **Target Platform for v1:**
   - Native iOS/cross-platform mobile app (Flutter or React Native), OR
   - Web app + Backend API first (live URL for recruiters + easy CSV upload), OR
   - Shared Backend API + Mobile app.
3. **Preferred Stack:** Languages/frameworks I already know (e.g., from Mobile Computing II) vs. want to learn.
4. **Target SA Bank(s):** Which bank CSV format(s) should we support first?
5. **Build Mode:** Choose between **Option A (Learning Scaffold)** or **Option B (Full Implementation)** once we run `/plan`.
