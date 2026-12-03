import {createRequire} from 'node:module';
const requireAgent = createRequire(import.meta.url);
import {randomUUID} from 'node:crypto';
import type {FastifyInstance} from 'fastify';

// Allowlist serializers: never serialize raw URL, IP, headers, body or error messages.
export const safeSerializers = {
  req: (req: {method?: string}) => ({method: req.method}),
  res: (res: {statusCode?: number}) => ({statusCode: res.statusCode}),
  err: (err: {name?: string; code?: string}) => ({type: err.name || 'Error', message: '[redacted]', stack: '[redacted]'})
};
export function registerObservability(app: FastifyInstance) {
  app.addHook('onRequest', async (req, reply) => {
    reply.header('x-request-id', req.id);
  });
  app.addHook('onResponse', async (req, reply) => {
    req.log.info({event: 'http_request', route: req.routeOptions.url || 'unmatched',
      method: req.method, statusCode: reply.statusCode, durationMs: reply.elapsedTime}, 'Request completed');
  });
}
export const generateRequestId = () => randomUUID();

// Explicit, bounded event schema: never include message text or conversation identifiers.
export function recordWhatsAppDecision(stage: string, optedOut: boolean, handoff: boolean) {
  const allowed = ['identifier','validator','service','sales','after_service','human_handoff'];
  if (!process.env.NEW_RELIC_LICENSE_KEY || !allowed.includes(stage)) return;
  try {
    const agent = requireAgent('newrelic') as {recordCustomEvent:(name:string,attributes:Record<string,string|boolean>)=>void};
    agent.recordCustomEvent('SansaWhatsAppDecision', {stage, optedOut, handoff});
  } catch { /* Telemetry failure must not break message ingestion. */ }
}
