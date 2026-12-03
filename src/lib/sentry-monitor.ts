import * as Sentry from '@sentry/node';

const stages = new Set(['identifier','validator','service','sales','after_service','human_handoff']);
const operations = ['whatsapp.ingestion', 'whatsapp.storage', 'health.database', 'demo.synthetic'] as const;
type Operation = (typeof operations)[number];
let ready = false;
const deploymentProbe = 'sansa.deployment.check';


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
    tracesSampler: ({name}) => name === deploymentProbe || process.env.SANSA_TELEMETRY_ENV === 'demo' ? 1 : 0.1,
    transport: options => {
      const transport = Sentry.makeNodeTransport(options);
      let reportedSuccess = false;
      let reportedFailure = false;
      return {
        flush: timeout => transport.flush(timeout),
        send: async envelope => {
          try {
            const result = await transport.send(envelope);
            const code = result.statusCode;
            if (code !== undefined && code >= 200 && code < 300) {
              if (!reportedSuccess) console.info('SANSA telemetry: Sentry accepted the first envelope');
              reportedSuccess = true;
            } else if (code !== undefined && !reportedFailure) {
              console.warn(`SANSA telemetry: Sentry returned HTTP ${code}`);
              reportedFailure = true;
            }
            return result;
          } catch (error) {
            if (!reportedFailure) console.warn('SANSA telemetry: transport could not reach Sentry');
            reportedFailure = true;
            throw error;
          }
        },
      };
    },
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

let probed = false;

// A single synthetic span per process, independent of traffic sampling.
// Called only once the real API has answered a database health check.
export function reportDeploymentProbe() {
  if (!ready || probed || process.env.SANSA_TELEMETRY_ENV === 'demo') return;
  probed = true;
  Sentry.startSpan({name: deploymentProbe, op:'sansa.deployment', forceTransaction:true},
    span => span.setAttribute('sansa.probe', true));
  void Sentry.flush(5000).catch(() => {});
}

export const flushMonitoring = () => Sentry.flush(5000);
