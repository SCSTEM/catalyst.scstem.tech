import * as Sentry from "@sentry/react";
import type { AnyRouter } from "@tanstack/react-router";

export const SENTRY_DSN = import.meta.env.VITE_SENTRY_DSN;

export const sentryEnabled = !!SENTRY_DSN;

export function initSentry(router: AnyRouter) {
  if (sentryEnabled) {
    Sentry.init({
      enabled: sentryEnabled,
      dsn: SENTRY_DSN,
      // Both vars are baked in by `mise run deploy`; a dev build has neither.
      environment: import.meta.env.VITE_SENTRY_ENVIRONMENT ?? "development",
      release: import.meta.env.VITE_SENTRY_RELEASE,
      sendDefaultPii: true,
      tracesSampleRate: 0.25,
      integrations: [
        Sentry.tanstackRouterBrowserTracingIntegration(router),
        Sentry.extraErrorDataIntegration(),
      ],
      beforeSend(event) {
        if (event.request?.headers) {
          delete event.request.headers.Authorization;
        }
        if (event.request?.url) {
          event.request.url = event.request.url.replace(/[?&](pass|token|password)=[^&]*/gi, "");
        }
        return event;
      },
    });
  }
}
