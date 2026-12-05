import { ApiError } from "./api";
import { t } from "./texts";

/** A message for the editor about a failed request. */
export function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return t.sessionExpired;
    if (error.status === 401) return t.unauthorized;
    if (error.status === 403) return error.email ? t.notAUser(error.email) : t.forbidden;
    if (error.status === 503) return t.notConfigured;
    if (error.status >= 500) {
      return error.requestId ? `${t.serverError} ${t.requestCode(error.requestId)}` : t.serverError;
    }
    return `${t.errorPrefix}: ${error.message}`;
  }
  return error instanceof Error ? `${t.errorPrefix}: ${error.message}` : t.loadFailed;
}
