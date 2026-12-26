import i18n from "@/i18n";

interface AxiosLikeError {
  isAxiosError?: boolean;
  code?: string;
  name?: string;
  message?: string;
  response?: {
    status?: number;
    data?: unknown;
  };
  request?: unknown;
}

function cleanValidationMessage(message: string): string {
  return message.replace(/^Value error,\s*/i, "").trim();
}

export function extractResponseDetail(data: unknown): string | null {
  if (!data || typeof data !== "object") {
    return null;
  }
  const record = data as Record<string, unknown>;
  const detail = record.detail;

  if (typeof detail === "string" && detail.trim()) {
    return cleanValidationMessage(detail);
  }

  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => {
        if (typeof item === "string") return cleanValidationMessage(item);
        if (item && typeof item === "object") {
          const entry = item as Record<string, unknown>;
          const raw =
            typeof entry.msg === "string"
              ? entry.msg
              : typeof entry.message === "string"
                ? entry.message
                : "";
          return raw ? cleanValidationMessage(raw) : "";
        }
        return "";
      })
      .filter(Boolean);
    if (messages.length > 0) {
      return messages.join("; ");
    }
  }

  if (detail && typeof detail === "object") {
    const entry = detail as Record<string, unknown>;
    if (typeof entry.msg === "string" && entry.msg.trim()) {
      return cleanValidationMessage(entry.msg);
    }
    if (typeof entry.message === "string" && entry.message.trim()) {
      return cleanValidationMessage(entry.message);
    }
  }

  if (typeof record.message === "string" && record.message.trim()) {
    return record.message.trim();
  }

  return null;
}

export function isCanceledRequestError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as AxiosLikeError;
  return err.code === "ERR_CANCELED" || err.name === "CanceledError" || err.name === "AbortError";
}

export function isBackendUnavailableError(error: unknown): boolean {
  if (!error || typeof error !== "object" || isCanceledRequestError(error)) {
    return false;
  }
  const err = error as AxiosLikeError;
  const status = err.response?.status;

  if (status === 502 || status === 503 || status === 504) {
    return true;
  }

  if (status === 500 && !extractResponseDetail(err.response?.data)) {
    return true;
  }

  if (!err.response && (err.isAxiosError || err.code === "ERR_NETWORK" || err.code === "ECONNABORTED" || Boolean(err.request))) {
    return true;
  }

  return false;
}

export function extractApiErrorMessage(error: unknown, fallback: string): string {
  if (isBackendUnavailableError(error)) {
    const status = (error as AxiosLikeError).response?.status;
    return status
      ? i18n.t("common:backendUnavailableWithStatus", { status })
      : i18n.t("common:backendUnavailable");
  }

  if (error && typeof error === "object") {
    const err = error as AxiosLikeError;
    const detail = extractResponseDetail(err.response?.data);
    if (detail) {
      return detail;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}
