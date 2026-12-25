const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const loggerPath = path.join(__dirname, '..', 'utils', 'logger.js');

function runLogger(env, body) {
  const code = `const logger = require(${JSON.stringify(loggerPath)});\n${body}`;
  const result = spawnSync(process.execPath, ['-e', code], {
    encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'production', LOG_TIMESTAMPS: 'false', ...env }
  });
  assert.equal(result.status, 0, result.stderr);
  return { stdout: result.stdout, stderr: result.stderr };
}

test('logger silencia todo con LOG_LEVEL=silent', () => {
  const { stdout, stderr } = runLogger({ LOG_LEVEL: 'silent' }, `
    logger.error('boom');
    logger.warn('ojo');
    logger.info('hola');
    logger.debug('detalle');
  `);
  assert.equal(stdout, '');
  assert.equal(stderr, '');
});

test('logger con LOG_LEVEL=debug emite todos los niveles', () => {
  const { stdout, stderr } = runLogger({ LOG_LEVEL: 'debug' }, `
    logger.debug('detalle');
    logger.info('hola');
    logger.warn('ojo');
    logger.error('boom');
  `);
  assert.match(stdout, /\[DEBUG\] detalle/);
  assert.match(stdout, /\[INFO\] hola/);
  assert.match(stderr, /\[WARN\] ojo/);
  assert.match(stderr, /\[ERROR\] boom/);
});

test('logger con LOG_LEVEL=warn omite debug e info', () => {
  const { stdout, stderr } = runLogger({ LOG_LEVEL: 'warn' }, `
    logger.info('hola');
    logger.debug('detalle');
    logger.warn('ojo');
    logger.error('boom');
  `);
  assert.equal(stdout, '');
  assert.match(stderr, /\[WARN\] ojo/);
  assert.match(stderr, /\[ERROR\] boom/);
});

test('logger respeta NODE_ENV=test por defecto (silencio)', () => {
  const { stdout, stderr } = runLogger({ NODE_ENV: 'test', LOG_LEVEL: '' }, `
    logger.info('hola');
    logger.error('boom');
  `);
  assert.equal(stdout, '');
  assert.equal(stderr, '');
});

test('logger formatea placeholders y errores', () => {
  const { stdout } = runLogger({ LOG_LEVEL: 'info' }, `
    logger.info('usuario %d con %s', 42, 'premium');
    logger.error('fallo:', new Error('algo salió mal'));
  `);
  assert.match(stdout, /usuario 42 con premium/);
});

test('logger añade timestamp cuando LOG_TIMESTAMPS no es false', () => {
  const { stdout } = runLogger({ LOG_LEVEL: 'info', LOG_TIMESTAMPS: 'true' }, `logger.info('con hora');`);
  assert.match(stdout, /^\[\d{4}-\d{2}-\d{2}T/);
});
