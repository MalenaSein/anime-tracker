const http = require('http');

// Arranca el app Express en un puerto efímero para pruebas de integración.
function startTestServer(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function request(server, method, path, { token, body, headers = {} } = {}) {
  const { port } = server.address();
  const finalHeaders = { ...headers };

  if (token) finalHeaders.authorization = `Bearer ${token}`;
  if (body !== undefined) {
    finalHeaders['content-type'] = finalHeaders['content-type'] || 'application/json';
  }

  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: finalHeaders,
    body: body === undefined
      ? undefined
      : (typeof body === 'string' ? body : JSON.stringify(body))
  });

  const text = await response.text();
  let parsed = text;
  try {
    parsed = JSON.parse(text);
  } catch {
    // deja el texto plano
  }

  return { status: response.status, headers: response.headers, body: parsed };
}

module.exports = { startTestServer, request };
