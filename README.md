# Randsafe

**Randsafe** is a South African personal budgeting and spending-discipline app built around **Capitec Bank CSV statements**. It helps students and young earners ring-fence savings first, see an honest daily **Safe-to-Spend** figure aligned to their payday cycle, fix inaccurate bank categories with custom rules, and spot impulse spending leaks before their allowance runs dry.

---

## Core Features

- **Idempotent Capitec CSV Ingestion:** Parses Capitec's 12-column CSV export into exact integer ZAR cents (`long`), safely skips zero-amount failed attempts, preserves same-minute identical transfers via SHA-256 fingerprinting, detects recurring subscriptions (`|REC_RECURRING_TXN`), and automatically reconciles `(Pending)` card swipes once they settle.
- **Custom Categorisation Rules Engine:** User-editable priority rules (`CONTAINS`, `STARTS_WITH`, `REGEX`) evaluated ahead of bank fallback categories, with per-transaction manual locks and one-click rule creation from any merchant.
- **Payday-Aligned Safe-to-Spend & Savings Discipline:** Supports custom South African payday cycles (e.g., 22nd of the month, shifted to the preceding Friday when the 22nd falls on a weekend), automatically separates Essentials from Wants, and calculates realistic save targets + a Payday Cash-Withdrawal split.
- **Money Leaks & Trends Analytics:** Multi-month spending vs. income breakdowns, avoidable bank-fee tracking, recurring subscription totals, and a "What You Could Have Saved" accountability view.
- **Optional AI Financial Coach:** Integrates with Google's free-tier Gemini API using strictly anonymised spending summaries (Java handles 100% of the financial arithmetic locally).

---

## Architecture & Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Backend API** | Java 27, Spring Boot 4.2, Spring Data JPA, Flyway |
| **Database** | H2 (file mode for local dev), PostgreSQL (`prod` profile) |
| **CSV Parsing** | Apache Commons CSV (`BankStatementParser` strategy pattern) |
| **Mobile App** | React Native, Expo SDK 58, Expo Router, TypeScript |
| **Testing** | JUnit 5, Spring MockMvc, SpringBootTest integration tests |

```text
randsafe/
├── backend/   # Spring Boot 4.2 REST API, Flyway migrations, Capitec parser & tests
└── mobile/    # Expo React Native TypeScript app (iOS / Android / Web)
```

---

## Local Development

### Prerequisites
- **Java 27+** (no global Maven install needed — uses `./mvnw`)
- **Node.js 22+ / 26+** and **npm**
- **Expo Go** on iPhone/Android for live mobile testing

### 1. Configure Environment (Optional)
Copy `.env.example` to `.env` if you want to enable the optional Gemini AI Financial Coach or API key protection:
```bash
cp .env.example .env
```

### 2. Run the Backend API
```bash
cd backend
./mvnw spring-boot:run
```
The API listens on `http://0.0.0.0:8080`. Health check:
```bash
curl http://localhost:8080/api/v1/health
```

### 3. Run the Backend Test Suite
```bash
cd backend
./mvnw test
```

### 4. Run the Mobile App
```bash
cd mobile
npm install
npx expo start
```
Scan the QR code in **Expo Go** on your phone and point the Server URL to your machine's LAN or Tailscale IP (`http://<your-ip>:8080`).

---

## Privacy & Security
- Raw bank statement CSVs (`*.csv` outside synthetic test fixtures), local H2 database files, and `.env` secrets are excluded via `.gitignore`.
- Account numbers are one-way hashed (SHA-256) during CSV parsing and are never stored in plaintext.
