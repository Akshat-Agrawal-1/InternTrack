export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = 'GET', body = {} } = {}) {
  try {
    const response = await fetch('/api' + path, {
      method,
      signal: AbortSignal.timeout(8000),
      ...(method === 'GET' ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    });
    const isJson = response.headers.get('content-type')?.includes('application/json');
    if (!response.ok) {
      const data = isJson ? await response.json().catch(() => null) : null;
      throw new ApiError(data?.error || 'The API returned an error (' + response.status + ').', response.status);
    }
    if (isJson) return await response.json();
    if (method !== 'GET' && (response.status === 204 || response.headers.get('content-length') === '0')) return;
    throw new ApiError('The API returned an unexpected response.');
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error.name === 'TimeoutError') throw new ApiError('The API took too long to respond.');
    if (error instanceof SyntaxError) throw new ApiError('The API returned invalid JSON.');
    throw new ApiError('Cannot connect to InternTrack. Check that the local server is running.');
  }
}
