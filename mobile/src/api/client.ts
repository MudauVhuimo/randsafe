export interface HealthResponse {
  status: string;
  app: string;
  version: string;
  timestamp: string;
}

export const DEFAULT_API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ?? 'http://10.17.219.44:8080';

export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

export async function checkHealth(baseUrl: string): Promise<HealthResponse> {
  const url = `${normalizeBaseUrl(baseUrl)}/api/v1/health`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${url}`);
    }
    return (await response.json()) as HealthResponse;
  } finally {
    clearTimeout(timeout);
  }
}
