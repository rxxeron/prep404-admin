'use client';

import { useEffect } from 'react';
import * as Sentry from '@sentry/browser';
import posthog from 'posthog-js';
import { AdminApiClient } from '../lib/api-client';
import { startClientLog } from '../lib/client-log';

let initialized = false;

export function ObservabilityBootstrap() {
  useEffect(() => {
    if (initialized || typeof window === 'undefined') return;
    initialized = true;
    startClientLog({ app: 'admin', api: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4140', token: () => AdminApiClient.getHeaders().Authorization?.replace(/^Bearer /, '') ?? null });

    const sentryDsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();
    if (sentryDsn) {
      Sentry.init({
        dsn: sentryDsn,
        environment: process.env.NODE_ENV || 'production',
        tracesSampleRate: 0.2,
        replaysOnErrorSampleRate: 1.0,
        replaysSessionSampleRate: 0.05,
        integrations: [Sentry.browserTracingIntegration(), Sentry.replayIntegration()],
        initialScope: { tags: { app: 'prep404-admin' } },
      });
    }

    const phKey = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim();
    if (phKey) {
      posthog.init(phKey, {
        api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim() || 'https://us.i.posthog.com',
        capture_pageview: true,
        capture_pageleave: true,
        autocapture: true,
        person_profiles: 'identified_only',
      });
    }
  }, []);

  return null;
}
