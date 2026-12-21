// Polyfill localStorage and document in Node test environment before importing api.ts
const storageMap = new Map<string, string>();
if (typeof globalThis.localStorage === 'undefined') {
  globalThis.localStorage = {
    getItem: (key: string) => storageMap.get(key) ?? null,
    setItem: (key: string, value: string) => storageMap.set(key, String(value)),
    removeItem: (key: string) => storageMap.delete(key),
    clear: () => storageMap.clear(),
    key: (index: number) => Array.from(storageMap.keys())[index] ?? null,
    length: 0,
  } as Storage;
}

const mockDocument = { cookie: '' };
if (typeof globalThis.document === 'undefined') {
  (globalThis as unknown as { document: { cookie: string } }).document = mockDocument;
}

import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !/\.[a-zA-Z0-9]+$/.test(specifier) &&
      context.parentURL
    ) {
      for (const ext of ['.ts', '.tsx']) {
        const candidateUrl = new URL(`${specifier}${ext}`, context.parentURL);
        if (existsSync(fileURLToPath(candidateUrl))) {
          return nextResolve(`${specifier}${ext}`, context);
        }
      }
    }
    return nextResolve(specifier, context);
  },
});

const { inventoryApi, ApiError } = await import('../api.ts');
const { DEMO_ADMIN_USER } = await import('../demoData.ts');

interface RecordedCall {
  url: string;
  init?: RequestInit;
}

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function createTextResponse(body: string, status: number): Response {
  return new Response(body, {
    status,
    headers: { 'Content-Type': 'text/plain' },
  });
}

describe('Pruebas Unitarias - inventoryApi (api.ts - Spec 010 RF-014)', () => {
  const originalFetch = globalThis.fetch;
  const originalConsoleWarn = console.warn;

  beforeEach(() => {
    storageMap.clear();
    document.cookie = '';
    console.warn = () => {};
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    console.warn = originalConsoleWarn;
    document.cookie = '';
  });

  describe('1. ensureCsrf()', () => {
    it('debe retornar true cuando GET /api/auth/csrf responde 200 OK', async () => {
      const calls: RecordedCall[] = [];
      globalThis.fetch = async (input, init) => {
        calls.push({ url: String(input), init });
        return createJsonResponse({ ready: true }, 200);
      };

      const ok = await inventoryApi.ensureCsrf();

      assert.equal(ok, true);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, '/api/auth/csrf');
      assert.equal(calls[0].init?.method, 'GET');
      assert.equal(calls[0].init?.credentials, 'include');
    });

    it('debe retornar false cuando el servidor responde con error HTTP', async () => {
      globalThis.fetch = async () => createJsonResponse({ message: 'Error' }, 500);

      const ok = await inventoryApi.ensureCsrf();
      assert.equal(ok, false);
    });

    it('debe retornar false sin lanzar excepción cuando falla la red', async () => {
      globalThis.fetch = async () => {
        throw new TypeError('Failed to fetch');
      };

      const ok = await inventoryApi.ensureCsrf();
      assert.equal(ok, false);
    });
  });

  describe('2. login()', () => {
    it('debe retornar DEMO_ADMIN_USER sin llamar fetch cuando isDemo es true', async () => {
      let called = false;
      globalThis.fetch = async () => {
        called = true;
        return createJsonResponse({}, 200);
      };

      const user = await inventoryApi.login('cualquiera', '1234', true);
      assert.deepEqual(user, DEMO_ADMIN_USER);
      assert.equal(called, false);
    });

    it('debe enviar JSON recortando username, incluir cabecera X-XSRF-TOKEN y validar /api/auth/me', async () => {
      const calls: RecordedCall[] = [];
      document.cookie = 'OTHER=1; XSRF-TOKEN=token%20csrf-123';

      globalThis.fetch = async (input, init) => {
        const url = String(input);
        calls.push({ url, init });

        if (url === '/api/auth/csrf') {
          return createJsonResponse({ ready: true }, 200);
        }
        if (url === '/api/auth/login') {
          return createJsonResponse({ authenticated: true }, 200);
        }
        if (url === '/api/auth/me') {
          return createJsonResponse(
            { username: 'maryuri', fullName: 'Maryuri Admin', role: 'ADMIN' },
            200
          );
        }
        return createJsonResponse({}, 404);
      };

      const user = await inventoryApi.login('  maryuri  ', 'claveSegura', false);

      assert.deepEqual(user, {
        username: 'maryuri',
        fullName: 'Maryuri Admin',
        role: 'ADMIN',
      });

      assert.deepEqual(
        calls.map((c) => c.url),
        ['/api/auth/csrf', '/api/auth/login', '/api/auth/csrf', '/api/auth/me']
      );

      const loginCall = calls[1];
      assert.equal(loginCall.init?.method, 'POST');
      assert.equal(loginCall.init?.credentials, 'include');

      const headers = loginCall.init?.headers as Record<string, string>;
      assert.equal(headers['Content-Type'], 'application/json');
      assert.equal(headers['Accept'], 'application/json');
      assert.equal(headers['X-XSRF-TOKEN'], 'token csrf-123');

      assert.deepEqual(JSON.parse(String(loginCall.init?.body)), {
        username: 'maryuri',
        password: 'claveSegura',
      });
    });

    it('debe omitir X-XSRF-TOKEN cuando no existe cookie XSRF-TOKEN', async () => {
      const calls: RecordedCall[] = [];
      document.cookie = '';

      globalThis.fetch = async (input, init) => {
        const url = String(input);
        calls.push({ url, init });
        if (url === '/api/auth/csrf') return createJsonResponse({ ready: true }, 200);
        if (url === '/api/auth/login') return createJsonResponse({}, 200);
        if (url === '/api/auth/me') {
          return createJsonResponse({ username: 'caterin', role: 'VENDEDOR' }, 200);
        }
        return createJsonResponse({}, 404);
      };

      const user = await inventoryApi.login('caterin', '1234', false);
      assert.equal(user.fullName, 'caterin');

      const headers = calls[1].init?.headers as Record<string, string>;
      assert.equal(headers['X-XSRF-TOKEN'], undefined);
    });

    it('debe lanzar ApiError 401 con mensaje del servidor y fallback por defecto', async () => {
      document.cookie = 'XSRF-TOKEN=abc';

      globalThis.fetch = async (input) => {
        if (String(input) === '/api/auth/csrf') return createJsonResponse({}, 200);
        return createJsonResponse({ message: 'Credenciales incorrectas' }, 401);
      };

      await assert.rejects(
        () => inventoryApi.login('maryuri', 'mala', false),
        (err: unknown) =>
          err instanceof ApiError &&
          err.status === 401 &&
          err.message === 'Credenciales incorrectas'
      );

      globalThis.fetch = async (input) => {
        if (String(input) === '/api/auth/csrf') return createJsonResponse({}, 200);
        return createTextResponse('Unauthorized', 401);
      };

      await assert.rejects(
        () => inventoryApi.login('maryuri', 'mala', false),
        (err: unknown) =>
          err instanceof ApiError &&
          err.status === 401 &&
          err.message === 'Usuario o contraseña incorrectos. Verifique sus credenciales de acceso.'
      );
    });

    it('debe lanzar ApiError 400 cuando el backend responde Bad Request', async () => {
      document.cookie = 'XSRF-TOKEN=abc';

      globalThis.fetch = async (input) => {
        if (String(input) === '/api/auth/csrf') return createJsonResponse({}, 200);
        return createJsonResponse({ message: 'El nombre de usuario es obligatorio' }, 400);
      };

      await assert.rejects(
        () => inventoryApi.login('', '', false),
        (err: unknown) =>
          err instanceof ApiError &&
          err.status === 400 &&
          err.message === 'El nombre de usuario es obligatorio'
      );
    });

    it('debe lanzar ApiError con status 0 ante error de red en POST /api/auth/login', async () => {
      document.cookie = 'XSRF-TOKEN=abc';

      globalThis.fetch = async (input) => {
        if (String(input) === '/api/auth/csrf') return createJsonResponse({}, 200);
        throw new TypeError('Network failure');
      };

      await assert.rejects(
        () => inventoryApi.login('maryuri', 'clave', false),
        (err: unknown) =>
          err instanceof ApiError &&
          err.status === 0 &&
          err.message ===
            'No se logró conectar con el servidor. Verifique su conexión e intente nuevamente.'
      );
    });

    it('debe lanzar ApiError 401 si /api/auth/me no retorna un usuario válido tras login', async () => {
      globalThis.fetch = async (input) => {
        const url = String(input);
        if (url === '/api/auth/csrf') return createJsonResponse({}, 200);
        if (url === '/api/auth/login') return createJsonResponse({}, 200);
        if (url === '/api/auth/me') return createJsonResponse({}, 401);
        return createJsonResponse({}, 404);
      };

      await assert.rejects(
        () => inventoryApi.login('maryuri', 'clave', false),
        (err: unknown) =>
          err instanceof ApiError &&
          err.status === 401 &&
          err.message ===
            'No fue posible validar el usuario y su rol después del inicio de sesión.'
      );
    });
  });

  describe('3. createInvoice()', () => {
    it('debe normalizar PARCIAL a ABONO_PARCIAL, enviar medioPagoInicial, notasPago y X-XSRF-TOKEN', async () => {
      const calls: RecordedCall[] = [];
      document.cookie = 'XSRF-TOKEN=csrf-factura-99';

      const facturaRespuesta = {
        id: 501,
        cliente: 'Laura Gómez',
        telefonoCliente: '3005551234',
        total: 120000,
        estadoPago: 'ABONO_PARCIAL',
        valorAbonado: 50000,
        saldoPendiente: 70000,
      };

      globalThis.fetch = async (input, init) => {
        const url = String(input);
        calls.push({ url, init });
        if (url === '/api/auth/csrf') return createJsonResponse({ ready: true }, 200);
        if (url === '/factura/crear') return createJsonResponse(facturaRespuesta, 201);
        return createJsonResponse({}, 404);
      };

      const created = await inventoryApi.createInvoice(
        {
          cliente: '  Laura Gómez  ',
          telefonoCliente: '  3005551234  ',
          detalles: [
            { producto: { id: 10 }, cantidad: 2 },
            { producto: { id: 15 }, cantidad: 1 },
          ],
          estadoPago: 'PARCIAL',
          valorAbonado: 50000,
          medioPagoInicial: 'NEQUI',
          notasPago: 'Primer abono por Nequi',
        },
        false
      );

      assert.deepEqual(created, facturaRespuesta);
      assert.deepEqual(
        calls.map((c) => c.url),
        ['/api/auth/csrf', '/factura/crear']
      );

      const postCall = calls[1];
      assert.equal(postCall.init?.method, 'POST');
      assert.equal(postCall.init?.credentials, 'include');

      const headers = postCall.init?.headers as Record<string, string>;
      assert.equal(headers['Content-Type'], 'application/json');
      assert.equal(headers['Accept'], 'application/json');
      assert.equal(headers['X-XSRF-TOKEN'], 'csrf-factura-99');

      assert.deepEqual(JSON.parse(String(postCall.init?.body)), {
        cliente: 'Laura Gómez',
        telefonoCliente: '3005551234',
        detalles: [
          { productoId: 10, cantidad: 2 },
          { productoId: 15, cantidad: 1 },
        ],
        estadoPago: 'ABONO_PARCIAL',
        valorAbonado: 50000,
        medioPagoInicial: 'NEQUI',
        notasPago: 'Primer abono por Nequi',
      });
    });

    it('debe usar medioPagoInicial EFECTIVO y notasPago null por defecto cuando se omiten', async () => {
      const calls: RecordedCall[] = [];
      document.cookie = 'XSRF-TOKEN=csrf-default';

      globalThis.fetch = async (input, init) => {
        const url = String(input);
        calls.push({ url, init });
        if (url === '/api/auth/csrf') return createJsonResponse({}, 200);
        if (url === '/factura/crear') return createJsonResponse({ id: 502, cliente: 'Ana', total: 40000 }, 201);
        return createJsonResponse({}, 404);
      };

      await inventoryApi.createInvoice(
        {
          cliente: 'Ana',
          detalles: [{ producto: { id: 3 }, cantidad: 1 }],
          estadoPago: 'PAGADA',
          valorAbonado: 40000,
        },
        false
      );

      const payload = JSON.parse(String(calls[1].init?.body));
      assert.equal(payload.estadoPago, 'PAGADA');
      assert.equal(payload.medioPagoInicial, 'EFECTIVO');
      assert.equal(payload.notasPago, null);
      assert.equal('telefonoCliente' in payload, false);
    });

    it('debe lanzar ApiError con el mensaje JSON del backend cuando crear factura falla', async () => {
      globalThis.fetch = async (input) => {
        if (String(input) === '/api/auth/csrf') return createJsonResponse({}, 200);
        return createJsonResponse({ message: 'Stock insuficiente para Base Fluida' }, 400);
      };

      await assert.rejects(
        () =>
          inventoryApi.createInvoice(
            {
              cliente: 'Cliente Prueba',
              detalles: [{ producto: { id: 1 }, cantidad: 99 }],
              estadoPago: 'PAGADA',
              valorAbonado: 99000,
            },
            false
          ),
        (err: unknown) =>
          err instanceof ApiError &&
          err.status === 400 &&
          err.message === 'Stock insuficiente para Base Fluida'
      );
    });
  });
});
