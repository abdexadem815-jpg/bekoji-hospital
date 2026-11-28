let inMemoryToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function setUnauthorizedHandler(handler: () => void): void {
  onUnauthorizedCallback = handler;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers ?? {});
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const response = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers,
  });

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    if (!response.ok) {
      throw new ApiError(response.status, 'REQUEST_FAILED', 'Request failed.');
    }
    return (await response.text()) as unknown as T;
  }

  const json = await response.json();
  if (!response.ok) {
    if (response.status === 401 && onUnauthorizedCallback && !path.startsWith('/api/auth/')) {
      onUnauthorizedCallback();
    }
    const errObj = json?.error ?? {};
    throw new ApiError(
      response.status,
      errObj.code ?? 'API_ERROR',
      errObj.message ?? 'An unexpected error occurred.',
      errObj.details
    );
  }

  return json as T;
}
