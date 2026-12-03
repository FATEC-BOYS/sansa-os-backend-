import {flushMonitoring,initSentryMonitoring,markDecision,monitorOperation,reportOperationFailure} from '../dist/lib/sentry-monitor.js';

if (!process.env.SENTRY_DSN || process.env.SANSA_TELEMETRY_ENV !== 'demo') {
  throw new Error('Set SENTRY_DSN and SANSA_TELEMETRY_ENV=demo for this synthetic smoke test.');
}

initSentryMonitoring();
const eventId = await monitorOperation('demo.synthetic', async () => {
  await monitorOperation('whatsapp.storage', async () => {});
  markDecision('service', false, false);
  return reportOperationFailure('demo.synthetic');
});
if (!eventId || !await flushMonitoring()) throw new Error('Could not flush synthetic monitoring event.');
console.log(`Synthetic Sentry event: ${eventId}`);
