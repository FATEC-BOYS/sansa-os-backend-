import 'dotenv/config';
// Load instrumentation before importing application modules; local runs need no account.
if (process.env.NEW_RELIC_LICENSE_KEY) {
  process.env.NEW_RELIC_HOME = process.cwd();
  const {register} = await import('node:module');
  register('newrelic/esm-loader.mjs', import.meta.url);
  await import('newrelic');
}
await import('../dist/server.js');
