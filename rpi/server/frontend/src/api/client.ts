/** A request the API answered with an error, its status kept to tell a refusal from a failure. */
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** What went wrong, as the API says it: { errors: [...] } or { error }, else the status. */
async function describe(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { errors?: unknown; error?: unknown };
    if (Array.isArray(body.errors) && body.errors.length) return body.errors.join(', ');
    if (typeof body.error === 'string') return body.error;
  } catch {
    // Not JSON, the status says it
  }
  return response.statusText || `HTTP ${response.status}`;
}

export async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) {
    throw new ApiError(await describe(response), response.status);
  }
  return (await response.json()) as T;
}

export const isAbort = (error: unknown): boolean =>
  error instanceof DOMException && error.name === 'AbortError';

export const errorMessage = (error: unknown, fallback: string): string =>
  error instanceof Error && error.message ? error.message : fallback;
