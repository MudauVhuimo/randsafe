import Constants from 'expo-constants';
import { File as ExpoFile } from 'expo-file-system';
import { Platform } from 'react-native';

import type {
  AiOrganiseResponse,
  AnalyticsSummaryResponse,
  BudgetEnvelopeDto,
  BudgetSettingsDto,
  CategoryDto,
  CategoryRuleDto,
  CoachInsightResponse,
  EntryType,
  HealthResponse,
  ImportSummaryResponse,
  IncomeBucket,
  PagedResponse,
  ReapplyRulesResponse,
  RecategoriseRequest,
  SafeToSpendResponse,
  SpendingGroup,
  TransactionDto,
  TransactionSort,
  UpdateBudgetSettingsRequest,
  UpsertEnvelopeRequest,
  UpsertRuleRequest,
} from './types';

export interface ApiConfig {
  baseUrl: string;
  apiKey?: string;
}

export function detectMetroApiUrl(): string | null {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as unknown as { manifest2?: { extra?: { expoGo?: { debuggerHost?: string } } } })
      .manifest2?.extra?.expoGo?.debuggerHost;
  if (!hostUri) return null;
  const host = hostUri.split(':')[0]?.trim();
  if (!host || host === 'localhost' || host === '127.0.0.1') return null;
  return `http://${host}:8080`;
}

export const DEFAULT_API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ??
  detectMetroApiUrl() ??
  'http://100.94.91.112:8080';

export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  skipJsonContentType?: boolean;
}

function buildHeaders(
  cfg: ApiConfig,
  extra?: HeadersInit,
  skipJsonContentType?: boolean
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (!skipJsonContentType) {
    headers['Content-Type'] = 'application/json';
  }
  if (cfg.apiKey && cfg.apiKey.trim().length > 0) {
    headers['X-API-Key'] = cfg.apiKey.trim();
  }
  if (extra && typeof extra === 'object' && !Array.isArray(extra)) {
    Object.assign(headers, extra);
  }
  return headers;
}

async function parseErrorMessage(
  response: Response,
  url: string
): Promise<string> {
  try {
    const text = await response.text();
    if (!text) {
      return `HTTP ${response.status} from ${url}`;
    }
    const parsed = JSON.parse(text) as { detail?: string; title?: string; error?: string };
    return parsed.detail ?? parsed.title ?? parsed.error ?? `HTTP ${response.status}: ${text}`;
  } catch {
    return `HTTP ${response.status} from ${url}`;
  }
}

async function requestJson<T>(
  cfg: ApiConfig,
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const url = `${normalizeBaseUrl(cfg.baseUrl)}${path}`;
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? 12000
  );

  try {
    const response = await fetch(url, {
      ...options,
      headers: buildHeaders(
        cfg,
        options.headers,
        options.skipJsonContentType || options.method === 'GET' || !options.body
      ),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(await parseErrorMessage(response, url));
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Request timed out (${url}). Check if the Randsafe server is running.`);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export async function checkHealth(
  baseUrl: string,
  apiKey?: string
): Promise<HealthResponse> {
  return requestJson<HealthResponse>(
    { baseUrl, apiKey },
    '/api/v1/health',
    { method: 'GET', timeoutMs: 5000 }
  );
}

export async function getSafeToSpend(
  cfg: ApiConfig,
  cycleKey?: string
): Promise<SafeToSpendResponse> {
  const qs = cycleKey ? `?cycle=${encodeURIComponent(cycleKey)}` : '';
  return requestJson<SafeToSpendResponse>(
    cfg,
    `/api/v1/dashboard/safe-to-spend${qs}`,
    { method: 'GET' }
  );
}

export async function getCoachInsights(
  cfg: ApiConfig,
  cycleKey?: string,
  refresh = false
): Promise<CoachInsightResponse> {
  const params = new URLSearchParams();
  if (cycleKey) params.set('cycle', cycleKey);
  if (refresh) params.set('refresh', 'true');
  const qs = params.toString() ? `?${params.toString()}` : '';
  return requestJson<CoachInsightResponse>(cfg, `/api/v1/coach/insights${qs}`, {
    method: 'GET',
    timeoutMs: 30000,
  });
}

export async function uploadCapitecCsv(
  cfg: ApiConfig,
  file: { uri: string; name: string; mimeType?: string; webFile?: File }
): Promise<ImportSummaryResponse> {
  let csvContent = '';

  if (Platform.OS === 'web') {
    if (file.webFile) {
      csvContent = await file.webFile.text();
    } else {
      const resp = await fetch(file.uri);
      csvContent = await resp.text();
    }
  } else {
    const localFile = new ExpoFile(file.uri);
    csvContent = await localFile.text();
  }

  if (!csvContent.trim()) {
    throw new Error('The selected CSV file is empty.');
  }

  return requestJson<ImportSummaryResponse>(cfg, '/api/v1/imports/csv/raw', {
    method: 'POST',
    body: JSON.stringify({
      bank: 'CAPITEC',
      filename: file.name || 'capitec_statement.csv',
      csvContent,
    }),
    timeoutMs: 30000,
  });
}

export async function listImports(
  cfg: ApiConfig
): Promise<ImportSummaryResponse[]> {
  return requestJson<ImportSummaryResponse[]>(cfg, '/api/v1/imports', {
    method: 'GET',
  });
}

export async function listCategories(cfg: ApiConfig): Promise<CategoryDto[]> {
  return requestJson<CategoryDto[]>(cfg, '/api/v1/categories', {
    method: 'GET',
  });
}

export interface TransactionSearchParams {
  from?: string;
  to?: string;
  categoryId?: number | null;
  entryType?: EntryType | null;
  spendingGroup?: SpendingGroup | null;
  displayName?: string;
  search?: string;
  pendingOnly?: boolean;
  recurringOnly?: boolean;
  maxAbsAmountCents?: number | null;
  sort?: TransactionSort;
  page?: number;
  size?: number;
}

export async function listTransactions(
  cfg: ApiConfig,
  params: TransactionSearchParams = {}
): Promise<PagedResponse<TransactionDto>> {
  const sp = new URLSearchParams();
  if (params.from) sp.set('from', params.from);
  if (params.to) sp.set('to', params.to);
  if (params.categoryId != null) sp.set('categoryId', String(params.categoryId));
  if (params.entryType) sp.set('entryType', params.entryType);
  if (params.spendingGroup) sp.set('spendingGroup', params.spendingGroup);
  if (params.displayName && params.displayName.trim()) {
    sp.set('displayName', params.displayName.trim());
  }
  if (params.search && params.search.trim()) sp.set('search', params.search.trim());
  if (params.pendingOnly) sp.set('pendingOnly', 'true');
  if (params.recurringOnly) sp.set('recurringOnly', 'true');
  if (params.maxAbsAmountCents != null) {
    sp.set('maxAbsAmountCents', String(params.maxAbsAmountCents));
  }
  if (params.sort) sp.set('sort', params.sort);
  sp.set('page', String(params.page ?? 0));
  sp.set('size', String(params.size ?? 30));

  return requestJson<PagedResponse<TransactionDto>>(
    cfg,
    `/api/v1/transactions?${sp.toString()}`,
    { method: 'GET' }
  );
}

export async function getTransactionById(
  cfg: ApiConfig,
  id: string
): Promise<TransactionDto> {
  return requestJson<TransactionDto>(
    cfg,
    `/api/v1/transactions/${encodeURIComponent(id)}`,
    { method: 'GET' }
  );
}

export async function updateIncomeBucket(
  cfg: ApiConfig,
  id: string,
  bucket: IncomeBucket
): Promise<TransactionDto> {
  return requestJson<TransactionDto>(
    cfg,
    `/api/v1/transactions/${encodeURIComponent(id)}/income-bucket`,
    {
      method: 'PATCH',
      body: JSON.stringify({ bucket }),
    }
  );
}

export async function recategoriseTransaction(
  cfg: ApiConfig,
  id: string,
  body: RecategoriseRequest
): Promise<TransactionDto> {
  return requestJson<TransactionDto>(
    cfg,
    `/api/v1/transactions/${encodeURIComponent(id)}/category`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  );
}

export async function listRules(cfg: ApiConfig): Promise<CategoryRuleDto[]> {
  return requestJson<CategoryRuleDto[]>(cfg, '/api/v1/rules', {
    method: 'GET',
  });
}

export async function createRule(
  cfg: ApiConfig,
  body: UpsertRuleRequest
): Promise<CategoryRuleDto> {
  return requestJson<CategoryRuleDto>(cfg, '/api/v1/rules', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function updateRule(
  cfg: ApiConfig,
  id: number,
  body: UpsertRuleRequest
): Promise<CategoryRuleDto> {
  return requestJson<CategoryRuleDto>(cfg, `/api/v1/rules/${id}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export async function deleteRule(cfg: ApiConfig, id: number): Promise<void> {
  return requestJson<void>(cfg, `/api/v1/rules/${id}`, {
    method: 'DELETE',
  });
}

export async function reapplyRules(
  cfg: ApiConfig
): Promise<ReapplyRulesResponse> {
  return requestJson<ReapplyRulesResponse>(cfg, '/api/v1/rules/reapply', {
    method: 'POST',
  });
}

export async function aiOrganiseCategories(
  cfg: ApiConfig
): Promise<AiOrganiseResponse> {
  return requestJson<AiOrganiseResponse>(cfg, '/api/v1/rules/ai-organise', {
    method: 'POST',
    timeoutMs: 30000,
  });
}

export async function getBudgetSettings(
  cfg: ApiConfig
): Promise<BudgetSettingsDto> {
  return requestJson<BudgetSettingsDto>(cfg, '/api/v1/budget/settings', {
    method: 'GET',
  });
}

export async function updateBudgetSettings(
  cfg: ApiConfig,
  body: UpdateBudgetSettingsRequest
): Promise<BudgetSettingsDto> {
  return requestJson<BudgetSettingsDto>(cfg, '/api/v1/budget/settings', {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export async function listEnvelopes(
  cfg: ApiConfig,
  cycleKey?: string
): Promise<BudgetEnvelopeDto[]> {
  const qs = cycleKey ? `?cycle=${encodeURIComponent(cycleKey)}` : '';
  return requestJson<BudgetEnvelopeDto[]>(
    cfg,
    `/api/v1/budget/envelopes${qs}`,
    { method: 'GET' }
  );
}

export async function upsertEnvelope(
  cfg: ApiConfig,
  body: UpsertEnvelopeRequest
): Promise<BudgetEnvelopeDto> {
  return requestJson<BudgetEnvelopeDto>(cfg, '/api/v1/budget/envelopes', {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export async function deleteEnvelope(
  cfg: ApiConfig,
  id: number
): Promise<void> {
  return requestJson<void>(cfg, `/api/v1/budget/envelopes/${id}`, {
    method: 'DELETE',
  });
}

export async function getAnalyticsSummary(
  cfg: ApiConfig,
  cycleKey?: string,
  months = 12
): Promise<AnalyticsSummaryResponse> {
  const sp = new URLSearchParams();
  if (cycleKey) sp.set('cycle', cycleKey);
  sp.set('months', String(months));
  return requestJson<AnalyticsSummaryResponse>(
    cfg,
    `/api/v1/analytics/summary?${sp.toString()}`,
    { method: 'GET' }
  );
}
