import * as Sentry from '@sentry/node';

const stages = new Set(['identifier','validator','service','sales','after_service','human_handoff']);
const operations = ['whatsapp.ingestion', 'whatsapp.storage', 'health.database', 'demo.synthetic'] as const;
type Operation = (typeof operations)[number];
let ready = false;

// Use only explicitly instrumented operations: no automatic request headers,
// breadcrumbs, SQL, AI inputs/outputs, log capture, or distributed trace headers.
export function initSentryMonitoring() {
  if (ready || !process.env.SENTRY_DSN) return;
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.SANSA_TELEMETRY_ENV === 'demo' ? 'demo' : 'production',
    enabled: true,
    defaultIntegrations: false,
    dataCollection: {
      userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false,
      databaseQueryData: false, genAI: {inputs: false, outputs: false},
      stackFrameVariables: false, frameContextLines: 0,
    },
    tracePropagationTargets: [],
    tracesSampleRate: process.env.SANSA_TELEMETRY_ENV === 'demo' ? 1 : 0.1,
  });
  ready = true;
}

export function monitorOperation<T>(name: Operation, run: () => T): T {
  if (!ready || !operations.includes(name)) return run();
  return Sentry.startSpan({name, op:'sansa.operation'}, run);
}

export function markDecision(stage: string, optedOut: boolean, handoff: boolean) {
  if (!ready || !stages.has(stage)) return;
  Sentry.getActiveSpan()?.setAttributes({
    'sansa.stage': stage, 'sansa.opted_out': optedOut, 'sansa.handoff': handoff,
  });
}

export function reportOperationFailure(name: Operation) {
  if (!ready || !operations.includes(name)) return undefined;
  // The original exception can contain customer data or credentials.
  return Sentry.captureException(new Error(`SANSA operation failed: ${name}`));
}

export const flushMonitoring = () => Sentry.flush(5000);
