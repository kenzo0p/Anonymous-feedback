import { AxiosError } from "axios";

/** The server's message for a failed request, or a plain fallback. */
export function apiErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  const message =
    error instanceof AxiosError ? error.response?.data?.message : undefined;
  return typeof message === "string" ? message : fallback;
}
