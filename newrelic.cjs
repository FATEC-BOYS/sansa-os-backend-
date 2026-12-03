exports.config = {
  app_name: [process.env.NEW_RELIC_APP_NAME || 'sansa-os-backend'],
  license_key: process.env.NEW_RELIC_LICENSE_KEY,
  distributed_tracing: {enabled: true},
  allow_all_headers: false,
  attributes: {exclude: ['request.headers.*', 'response.headers.*', 'request.parameters.*', 'request.uri', 'request.url', 'http.url', 'db.statement']},
  application_logging: {enabled: false},
  ai_monitoring: {enabled: false},
  error_collector: {enabled: true, strip_exception_messages: {enabled: true}},
  logging: {level: 'warn', filepath: 'stdout'}
};
