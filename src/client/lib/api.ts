import type { ApiType } from "@server/app";
import { hc } from "hono/client";

const FETCH_TIMEOUT_MS = 15_000;

type JsonResponse = {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
};

// `fetchJson` throws on any non-2xx response, so callers only ever observe the
// success branch. Hono types each handler return as a `ClientResponse` whose
// `status` is either a wide success type (`ContentfulStatusCode`, which 200 is
// assignable to) or a narrow error literal (e.g. `401`, `404`). We keep only
// the members that admit a 200 — dropping the error branches — and read their
// JSON payload. The DOM `Response` (`status: number`) admits 200 too, so it
// passes through unchanged.
type StatusOf<R> = R extends { status: infer S } ? S : never;

type SuccessMember<R> = R extends unknown ? (200 extends StatusOf<R> ? R : never) : never;

type SuccessPayload<R extends JsonResponse> = [SuccessMember<R>] extends [never]
  ? Awaited<ReturnType<R["json"]>>
  : Awaited<ReturnType<SuccessMember<R>["json"]>>;

export class SessionExpiredError extends Error {
  constructor() {
    super("Session expired");
    this.name = "SessionExpiredError";
  }
}

export class ApiError extends Error {
  constructor(public readonly status: number) {
    super(`API error: ${status}`);
    this.name = "ApiError";
  }
}

let sessionExpiredCallback: (() => void) | null = null;

export function onSessionExpired(cb: () => void): () => void {
  sessionExpiredCallback = cb;
  return () => {
    sessionExpiredCallback = null;
  };
}

function authFetch(input: RequestInfo | URL, init?: RequestInit) {
  const timeoutSignal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeoutSignal]) : timeoutSignal;
  return fetch(input, { ...init, credentials: "include", signal });
}

export const apiClient = hc<ApiType>("/", { fetch: authFetch });

export async function fetchJson<R extends JsonResponse>(response: R): Promise<SuccessPayload<R>> {
  if (!response.ok) {
    if (response.status === 401) {
      sessionExpiredCallback?.();
      throw new SessionExpiredError();
    }
    throw new ApiError(response.status);
  }
  // hono's client types guarantee the ok-branch body shape (see SuccessPayload).
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return response.json() as Promise<SuccessPayload<R>>;
}
