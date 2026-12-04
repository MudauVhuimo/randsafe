export type SpendingGroup =
  | 'ESSENTIAL'
  | 'WANT'
  | 'FEE'
  | 'SAVINGS_TRANSFER'
  | 'INCOME'
  | 'EXTRA_INCOME'
  | 'PASS_THROUGH';

export type EntryType =
  | 'EXPENSE'
  | 'INCOME'
  | 'FEE'
  | 'TRANSFER_IN'
  | 'TRANSFER_OUT'
  | 'REFUND';

export type SavingsIntensity = 'BALANCED' | 'FOCUSED' | 'STRICT';

export type RuleMatchField = 'DESCRIPTION' | 'ORIGINAL_DESCRIPTION' | 'ANY';

export type RuleMatchType = 'CONTAINS' | 'STARTS_WITH' | 'REGEX';

export type TransactionSort =
  | 'date_desc'
  | 'date_asc'
  | 'amount_asc'
  | 'amount_desc';

export type IncomeBucket = 'ALLOWANCE' | 'EXTRA' | 'EXCLUDED';

export interface HealthResponse {
  status: string;
  app: string;
  version: string;
  timestamp: string;
}

export interface CategoryDto {
  id: number;
  slug: string;
  name: string;
  colorHex: string;
  iconName: string;
  spendingGroup: SpendingGroup;
  countsAsSpending: boolean;
  system: boolean;
}

export interface TransactionDto {
  id: string;
  postingDate: string;
  transactionAt: string;
  displayName?: string;
  description: string;
  originalDescription: string;
  bankParentCategory: string | null;
  bankCategory: string | null;
  entryType: EntryType;
  amountCents: number;
  balanceAfterCents: number | null;
  pending: boolean;
  recurring: boolean;
  categoryLocked: boolean;
  category: CategoryDto;
}

export interface PagedResponse<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  totalAmountCents?: number | null;
}

export interface ImportSummaryResponse {
  batchId: string;
  bankCode: string;
  filename: string;
  totalRows: number;
  importedRows: number;
  duplicateRows: number;
  reconciledPendingRows: number;
  skippedZeroAmountRows: number;
  settledBalanceCents: number;
  pendingHoldsCents: number;
  availableBalanceCents: number;
  importedAt: string;
}

export interface CategoryRuleDto {
  id: number;
  category: CategoryDto;
  matchField: RuleMatchField;
  matchType: RuleMatchType;
  pattern: string;
  priority: number;
  active: boolean;
  createdAt: string;
}

export interface UpsertRuleRequest {
  categoryId: number;
  matchField: RuleMatchField;
  matchType: RuleMatchType;
  pattern: string;
  priority?: number;
  active?: boolean;
}

export interface RecategoriseRequest {
  categoryId: number;
  createRule: boolean;
  rulePattern?: string | null;
  displayName?: string | null;
}

export interface ReapplyRulesResponse {
  evaluatedTransactions: number;
  updatedTransactions: number;
}

export interface OrganisedMerchant {
  merchant: string;
  categorySlug: string;
  categoryName: string;
  matchingTransactions: number;
  reason: string;
}

export interface AiOrganiseResponse {
  provider: string;
  modelName: string;
  merchantsAnalysed: number;
  rulesCreated: number;
  transactionsUpdated: number;
  changes: OrganisedMerchant[];
}

export interface BudgetSettingsDto {
  cycleStartDay: number;
  adjustWeekendToPreviousFriday: boolean;
  savingsIntensity: SavingsIntensity;
  surplusSavePercent: number;
  includePendingInSafeToSpend: boolean;
  updatedAt: string;
}

export interface UpdateBudgetSettingsRequest {
  cycleStartDay: number;
  adjustWeekendToPreviousFriday: boolean;
  savingsIntensity: SavingsIntensity;
  includePendingInSafeToSpend: boolean;
}

export interface BudgetEnvelopeDto {
  id: number;
  category: CategoryDto;
  cycleKey: string;
  limitCents: number;
  alertThresholdPct: number;
}

export interface UpsertEnvelopeRequest {
  categoryId: number;
  cycleKey: string;
  limitCents: number;
  alertThresholdPct: number;
}

export interface PaydayActionPlan {
  lockInSavingsCents: number;
  keepOnCardCents: number;
  withdrawAsCashCents: number;
  recurringSubscriptionsCents: number;
  cardBufferCents: number;
  summary: string;
}

export interface EnvelopeProgress {
  envelopeId: number;
  category: CategoryDto;
  limitCents: number;
  spentCents: number;
  remainingCents: number;
  percentUsed: number;
  alertThresholdPct: number;
  status: 'OK' | 'WARNING' | 'EXCEEDED';
}

export interface DepositItem {
  id: string;
  transactionAt: string;
  displayName?: string;
  description: string;
  originalDescription: string;
  amountCents: number;
  countedAsIncome: boolean;
  incomeBucket?: IncomeBucket;
  category: CategoryDto;
}

export interface SubscriptionScheduleItem {
  merchant: string;
  searchKeyword?: string;
  expectedAmountCents: number;
  typicalDayOfMonth: number;
  dueDateInCycle: string;
  daysAfterPayday: number;
  daysUntilDue: number;
  paidThisCycle: boolean;
}

export interface SafeToSpendResponse {
  cycleKey: string;
  cycleStart: string;
  cycleEnd: string;
  nextPayday: string;
  totalDays: number;
  daysElapsed: number;
  daysRemaining: number;
  settledBalanceCents: number;
  currentBalanceCents: number;
  cycleIncomeCents: number;
  extraIncomeCents: number;
  excludedDepositsCents: number;
  rollingEssentialBaselineCents: number;
  saveableSurplusCents: number;
  savingsIntensity: SavingsIntensity;
  surplusSavePercent: number;
  autoSaveTargetCents: number;
  actualSavedCents: number;
  totalSpentCents: number;
  essentialSpentCents: number;
  wantsSpentCents: number;
  feesSpentCents: number;
  pendingSpentCents: number;
  remainingBudgetCents: number;
  safeToSpendPerDayCents: number;
  remainingSubscriptionsDueCents: number;
  paydayPlan: PaydayActionPlan;
  envelopes: EnvelopeProgress[];
  cycleDeposits: DepositItem[];
  upcomingSubscriptions: SubscriptionScheduleItem[];
}

export interface CategorySpend {
  category: CategoryDto;
  spentCents: number;
  transactionCount: number;
  percentOfTotal: number;
}

export interface CategoryAverage {
  category: CategoryDto;
  monthlyAverageCents: number;
  periodTotalCents: number;
  currentCycleCents: number;
  monthsPresent: number;
  percentOfAvgSpend: number;
  fixedEssential: boolean;
}

export interface MonthlyTrend {
  cycleKey: string;
  incomeCents: number;
  essentialCents: number;
  wantsCents: number;
  feesCents: number;
  savedCents: number;
  netCents: number;
}

export interface MerchantLeak {
  merchant: string;
  searchKeyword?: string;
  totalSpentCents: number;
  swipeCount: number;
}

export interface MoneyLeaks {
  wantsTotalCents: number;
  bankFeesTotalCents: number;
  smallSwipesUnderR50TotalCents: number;
  smallSwipesCount: number;
  recurringMonthlyCents: number;
  recurringAnnualizedCents: number;
  topImpulseMerchants: MerchantLeak[];
}

export interface SavingsExample {
  title: string;
  monthlySavingsCents: number;
  annualSavingsCents: number;
  detail: string;
}

export interface StingReport {
  totalIncomePeriodCents: number;
  totalWantsPeriodCents: number;
  totalFeesPeriodCents: number;
  actualSavedPeriodCents: number;
  responsibleSaveTargetPeriodCents: number;
  missedSavingsCents: number;
  headline: string;
  concreteExamples?: SavingsExample[];
}

export interface AnalyticsSummaryResponse {
  cycleKey: string;
  windowStart: string;
  windowEnd: string;
  monthsAnalyzed: number;
  cyclesWithData: number;
  avgMonthlyEssentialCents: number;
  avgMonthlyDiscretionaryCents: number;
  categoryBreakdown: CategorySpend[];
  categoryAverages: CategoryAverage[];
  monthlyTrends: MonthlyTrend[];
  moneyLeaks: MoneyLeaks;
  stingReport: StingReport;
}

export interface CoachInsightResponse {
  cycleKey: string;
  provider: string;
  modelName: string;
  cached: boolean;
  generatedAt: string;
  verdict: string;
  moneyLeaks: string[];
  actionSteps: string[];
  paydayCashTip: string;
}
