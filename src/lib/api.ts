export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export type AuthScope = 'student' | 'faculty' | 'worker' | 'admin' | 'default';

// Held strictly in JS memory (never localStorage or sessionStorage) so authenticated
// requests also succeed in strict iframe environments and multi-portal workflows.
const tokensByScope: Partial<Record<AuthScope, string>> = {};
let activeScope: AuthScope = 'default';

export function setActiveAuthScope(scope: AuthScope): void {
  activeScope = scope;
}

export function getActiveAuthScope(): AuthScope {
  return activeScope;
}

export function setSessionToken(token: string | null, scope: AuthScope = 'default'): void {
  const clean = token && token.trim() ? token.trim() : null;
  if (clean) {
    tokensByScope[scope] = clean;
    tokensByScope.default = clean;
    if (scope !== 'default') {
      activeScope = scope;
    }
  } else {
    const prev = tokensByScope[scope];
    delete tokensByScope[scope];
    if (scope === 'default' || (prev && tokensByScope.default === prev)) {
      delete tokensByScope.default;
    }
  }
}

export function getSessionToken(scope: AuthScope = activeScope): string | null {
  if (scope !== 'default' && tokensByScope[scope]) {
    return tokensByScope[scope] ?? null;
  }
  return tokensByScope[activeScope] ?? tokensByScope.default ?? null;
}

function resolveScopeForUrl(url: string): AuthScope {
  if (url.startsWith('/api/admin') || url.startsWith('/api/technicians')) {
    return 'admin';
  }
  if (url.startsWith('/api/faculty')) {
    return 'faculty';
  }
  if (url.startsWith('/api/worker')) {
    return 'worker';
  }
  if (
    url.startsWith('/api/issues/mine') ||
    url.startsWith('/api/complaints/mine') ||
    url === '/api/issues' ||
    url === '/api/complaints'
  ) {
    return 'student';
  }
  if (url.startsWith('/api/auth/me')) {
    const match = url.match(/[?&]scope=(student|faculty|worker|admin)\b/);
    if (match) {
      return match[1] as AuthScope;
    }
  }
  return activeScope;
}

export async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'CampusCare');

  const requestScope = resolveScopeForUrl(url);
  if (requestScope !== 'default' && !headers.has('X-Auth-Scope')) {
    headers.set('X-Auth-Scope', requestScope);
  }

  const token =
    requestScope !== 'default'
      ? tokensByScope[requestScope] ?? tokensByScope.default ?? null
      : getSessionToken(activeScope);

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...init,
    cache: 'no-store',
    credentials: 'include',
    headers,
  });

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errorMessage =
      typeof parsed === 'object' &&
      parsed !== null &&
      'error' in parsed &&
      typeof (parsed as { error: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : `Request failed (${response.status})`;
    throw new ApiError(errorMessage, response.status);
  }

  return parsed as T;
}
