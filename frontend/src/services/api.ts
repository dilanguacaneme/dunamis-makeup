import type {
  Producto,
  ProductoInput,
  FacturaInput,
  Factura,
  Usuario,
  Marca,
  MarcaInput,
  Categoria,
  CategoriaInput,
  MedioPago,
} from '../types';
import { demoStore, DEMO_ADMIN_USER } from './demoData';

const BASE_URL = ''; // Relative path leverages Vite dev server proxy or same-origin deployment

function getXsrfToken(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(^|;)\s*XSRF-TOKEN\s*=\s*([^;]+)/);
  return match ? decodeURIComponent(match[2]) : null;
}

export class ApiError extends Error {
  status: number;
  data: any;

  constructor(message: string, status: number, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

interface BuildHeadersOptions {
  json?: boolean;
  includeCsrf?: boolean;
}

function buildHeaders({ json = false, includeCsrf = false }: BuildHeadersOptions = {}): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (json) {
    headers['Content-Type'] = 'application/json';
  }

  if (includeCsrf) {
    const token = getXsrfToken();
    if (token) {
      headers['X-XSRF-TOKEN'] = token;
    }
  }

  return headers;
}

async function parseErrorMessage(
  res: Response,
  fallbackMessage: string,
  mode: 'json' | 'text' = 'text'
): Promise<string> {
  if (mode === 'json') {
    try {
      const errJson = await res.json();
      if (errJson?.message) {
        return errJson.message;
      }
    } catch {
      // ignore non-JSON error body
    }
    return fallbackMessage;
  }

  let errorText = await res.text();
  try {
    const parsed = JSON.parse(errorText);
    if (parsed?.message) {
      errorText = parsed.message;
    }
  } catch {
    // ignore non-JSON responses
  }
  return errorText || fallbackMessage;
}

function fetchResource(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${BASE_URL}${path}`, {
    credentials: 'include',
    ...init,
  });
}

interface RequestJsonOptions<T> {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  json?: boolean;
  requiresCsrf?: boolean;
  errorMessage: string | ((status: number) => string);
  errorParseMode?: 'json' | 'text';
  skipErrorBody?: boolean;
  validateJsonContentType?: boolean;
  emptyStatus?: {
    status: number;
    value: T;
  };
}

async function requestJson<T>(path: string, options: RequestJsonOptions<T>): Promise<T> {
  const {
    method = 'GET',
    body,
    json = body !== undefined,
    requiresCsrf = false,
    errorMessage,
    errorParseMode = 'text',
    skipErrorBody = false,
    validateJsonContentType = false,
    emptyStatus,
  } = options;

  if (requiresCsrf) {
    await inventoryApi.ensureCsrf();
  }

  const headers = buildHeaders({
    json,
    includeCsrf: requiresCsrf || method !== 'GET',
  });

  const res = await fetchResource(path, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  if (emptyStatus && res.status === emptyStatus.status) {
    return emptyStatus.value;
  }

  if (!res.ok) {
    const fallback = typeof errorMessage === 'function' ? errorMessage(res.status) : errorMessage;
    const message = skipErrorBody
      ? fallback
      : await parseErrorMessage(res, fallback, errorParseMode);
    throw new ApiError(message, res.status);
  }

  if (validateJsonContentType) {
    const contentType = res.headers.get('content-type');
    if (contentType && !contentType.includes('application/json')) {
      throw new ApiError(
        'El servidor devolvió una respuesta no válida (HTML en lugar de JSON). Verifique el proxy del backend.',
        res.status
      );
    }
  }

  return await res.json();
}

function buildCategoryPayloadFields(input: Partial<ProductoInput>): Record<string, unknown> {
  if (input.categoriaId !== undefined) {
    return { categoriaId: input.categoriaId };
  }
  if (input.categoria !== undefined) {
    if (typeof input.categoria === 'object' && input.categoria?.id) {
      return { categoriaId: input.categoria.id };
    }
    return { categoria: input.categoria };
  }
  return {};
}

export const inventoryApi = {
  // CSRF handshake
  async ensureCsrf(): Promise<boolean> {
    try {
      const res = await fetchResource('/api/auth/csrf', { method: 'GET' });
      return res.ok;
    } catch (err) {
      console.warn('Backend CSRF check failed:', err);
      return false;
    }
  },

  // Auth: Current logged in user
  async getCurrentUser(isDemo: boolean): Promise<Usuario | null> {
    if (isDemo) {
      return DEMO_ADMIN_USER;
    }

    try {
      const res = await fetchResource('/api/auth/me', {
        method: 'GET',
        headers: buildHeaders(),
      });

      if (res.status === 401 || res.status === 403 || !res.ok) {
        return null;
      }

      const data = await res.json();
      if (data.role !== 'ADMIN' && data.role !== 'VENDEDOR') {
        return null;
      }

      return {
        username: data.username,
        fullName: data.fullName || data.username,
        role: data.role,
      };
    } catch {
      return null;
    }
  },

  // Auth: Login
  async login(username: string, password: string, isDemo: boolean): Promise<Usuario> {
    if (isDemo) {
      return DEMO_ADMIN_USER;
    }

    await this.ensureCsrf();

    try {
      await requestJson('/api/auth/login', {
        method: 'POST',
        body: {
          username: username.trim(),
          password,
        },
        errorParseMode: 'json',
        errorMessage: 'Usuario o contraseña incorrectos. Verifique sus credenciales de acceso.',
      });

      // Refresh CSRF after login
      await this.ensureCsrf();

      const user = await this.getCurrentUser(false);
      if (!user) {
        throw new ApiError('No fue posible validar el usuario y su rol después del inicio de sesión.', 401);
      }
      return user;
    } catch (err: any) {
      if (err instanceof ApiError) {
        throw err;
      }
      throw new ApiError(
        'No se logró conectar con el servidor. Verifique su conexión e intente nuevamente.',
        0
      );
    }
  },

  // Auth: Logout
  async logout(isDemo: boolean): Promise<void> {
    if (isDemo) return;

    await this.ensureCsrf();

    try {
      await fetchResource('/api/auth/logout', {
        method: 'POST',
        headers: buildHeaders({ includeCsrf: true }),
      });
    } catch (e) {
      console.warn('Logout network error:', e);
    }
  },

  // Products: Get all
  async getProducts(isDemo: boolean, incluirInactivos = false): Promise<Producto[]> {
    if (isDemo) {
      return demoStore.getProducts(incluirInactivos);
    }

    const query = incluirInactivos ? '?incluirInactivos=true' : '';
    return requestJson<Producto[]>(`/producto/obtener-productos${query}`, {
      emptyStatus: { status: 204, value: [] },
      errorMessage: (status) => `Error al consultar productos (${status})`,
    });
  },

  // Products: Total inventory valuation
  async getTotalInventory(isDemo: boolean): Promise<number> {
    if (isDemo) {
      return demoStore.getTotalInventory();
    }

    const data = await requestJson<unknown>('/producto/total-inventario', {
      emptyStatus: { status: 404, value: 0 },
      skipErrorBody: true,
      errorMessage: (status) => `Error al obtener total de inventario (${status})`,
    });

    return typeof data === 'number' ? data : 0;
  },

  // Products: Low stock products (acabarse) - returns items where cantidad <= umbral (default 0)
  async getLowStockProducts(isDemo: boolean, umbral?: number): Promise<Producto[]> {
    if (isDemo) {
      return demoStore.getLowStockProducts(umbral);
    }

    const query = umbral !== undefined ? `?umbral=${umbral}` : '';
    return requestJson<Producto[]>(`/producto/acabarse${query}`, {
      errorMessage: (status) => `Error al consultar productos agotados (${status})`,
    });
  },

  // Products: Create
  async createProduct(input: ProductoInput, isDemo: boolean): Promise<Producto> {
    if (isDemo) {
      return demoStore.createProduct(input);
    }

    const bodyPayload: Record<string, unknown> = {
      nombre: input.nombre.trim(),
      precio: Number(input.precio),
      cantidad: Math.max(0, Number(input.cantidad)),
      ...buildCategoryPayloadFields(input),
      ...(input.marca?.id ? { marcaId: input.marca.id } : {}),
      ...(input.tono !== undefined ? { tono: input.tono } : {}),
    };

    return requestJson<Producto>('/producto/crear', {
      method: 'POST',
      requiresCsrf: true,
      body: bodyPayload,
      errorMessage: (status) => `Error al crear producto (${status})`,
    });
  },

  // Products: Update
  async updateProduct(id: number, input: Partial<ProductoInput>, isDemo: boolean): Promise<Producto> {
    if (isDemo) {
      return demoStore.updateProduct(id, input);
    }

    const bodyPayload: Record<string, unknown> = {
      ...(input.nombre !== undefined ? { nombre: input.nombre.trim() } : {}),
      ...(input.precio !== undefined ? { precio: Number(input.precio) } : {}),
      ...(input.cantidad !== undefined ? { cantidad: Math.max(0, Number(input.cantidad)) } : {}),
      ...buildCategoryPayloadFields(input),
      ...(input.marca?.id !== undefined ? { marcaId: input.marca.id } : {}),
      ...(input.tono !== undefined ? { tono: input.tono } : {}),
      ...(input.activo !== undefined ? { activo: input.activo } : {}),
    };

    return requestJson<Producto>(`/producto/actualizar/${id}`, {
      method: 'PATCH',
      requiresCsrf: true,
      body: bodyPayload,
      errorMessage: (status) => `Error al actualizar producto (${status})`,
    });
  },

  // Products: Delete
  async deleteProduct(id: number, isDemo: boolean): Promise<Producto> {
    if (isDemo) {
      return demoStore.deleteProduct(id);
    }

    return requestJson<Producto>(`/producto/borrar-producto-por-id/${id}`, {
      method: 'DELETE',
      json: false,
      requiresCsrf: true,
      errorMessage: (status) => `Error al eliminar producto (${status})`,
    });
  },

  // --- BRANDS API ---
  async getBrands(isDemo: boolean, incluirInactivas = false): Promise<Marca[]> {
    if (isDemo) {
      return demoStore.getBrands(incluirInactivas);
    }

    const query = incluirInactivas ? '?incluirInactivas=true' : '';
    return requestJson<Marca[]>(`/marcas${query}`, {
      validateJsonContentType: true,
      errorMessage: (status) => `Error al consultar marcas (${status})`,
    });
  },

  async createBrand(input: MarcaInput, isDemo: boolean): Promise<Marca> {
    if (isDemo) {
      return demoStore.createBrand(input);
    }

    return requestJson<Marca>('/marcas', {
      method: 'POST',
      requiresCsrf: true,
      body: { nombre: input.nombre.trim() },
      errorMessage: (status) => `Error al crear marca (${status})`,
    });
  },

  async updateBrand(id: number, input: Partial<MarcaInput>, isDemo: boolean): Promise<Marca> {
    if (isDemo) {
      return demoStore.updateBrand(id, input);
    }

    return requestJson<Marca>(`/marcas/${id}`, {
      method: 'PATCH',
      requiresCsrf: true,
      body: input,
      errorMessage: (status) => `Error al actualizar marca (${status})`,
    });
  },

  // --- CATEGORIES API ---
  async getCategories(isDemo: boolean, incluirInactivas = false): Promise<Categoria[]> {
    if (isDemo) {
      return demoStore.getCategories(incluirInactivas);
    }

    const query = incluirInactivas ? '?incluirInactivas=true' : '';
    return requestJson<Categoria[]>(`/categorias${query}`, {
      validateJsonContentType: true,
      errorMessage: (status) => `Error al consultar categorías (${status})`,
    });
  },

  async createCategory(input: CategoriaInput, isDemo: boolean): Promise<Categoria> {
    if (isDemo) {
      return demoStore.createCategory(input);
    }

    return requestJson<Categoria>('/categorias', {
      method: 'POST',
      requiresCsrf: true,
      body: { nombre: input.nombre.trim() },
      errorMessage: (status) => `Error al crear categoría (${status})`,
    });
  },

  async updateCategory(id: number, input: Partial<CategoriaInput>, isDemo: boolean): Promise<Categoria> {
    if (isDemo) {
      return demoStore.updateCategory(id, input);
    }

    return requestJson<Categoria>(`/categorias/${id}`, {
      method: 'PATCH',
      requiresCsrf: true,
      body: input,
      errorMessage: (status) => `Error al actualizar categoría (${status})`,
    });
  },

  // --- INVOICES API ---
  async getInvoices(isDemo: boolean, userRole?: string, username?: string): Promise<Factura[]> {
    if (isDemo) {
      return demoStore.getInvoices(userRole, username);
    }

    return requestJson<Factura[]>('/factura/obtener-facturas', {
      skipErrorBody: true,
      errorMessage: (status) => `Error al consultar facturas (${status})`,
    });
  },

  async getInvoiceById(id: number, isDemo: boolean, userRole?: string, username?: string): Promise<Factura> {
    if (isDemo) {
      return demoStore.getInvoiceById(id, userRole, username);
    }

    return requestJson<Factura>(`/factura/obtener-factura-por-id/${id}`, {
      skipErrorBody: true,
      errorMessage: (status) => `Error al consultar factura #${id} (${status})`,
    });
  },

  async createInvoice(input: FacturaInput, isDemo: boolean, currentUser?: Usuario | null): Promise<Factura> {
    if (isDemo) {
      return demoStore.createInvoice(input, currentUser);
    }

    // Map input to match CrearFacturaRequest DTO
    const estadoPagoNormalizado =
      input.estadoPago === 'PARCIAL' ? 'ABONO_PARCIAL' : input.estadoPago;
    const bodyPayload: Record<string, unknown> = {
      cliente: input.cliente.trim(),
      detalles: input.detalles.map((d) => ({
        productoId: d.producto.id,
        cantidad: d.cantidad,
      })),
      estadoPago: estadoPagoNormalizado,
      valorAbonado: input.valorAbonado,
      medioPagoInicial: input.medioPagoInicial || 'EFECTIVO',
      notasPago: input.notasPago || null,
      ...(input.telefonoCliente ? { telefonoCliente: input.telefonoCliente.trim() } : {}),
    };

    return requestJson<Factura>('/factura/crear', {
      method: 'POST',
      requiresCsrf: true,
      body: bodyPayload,
      errorMessage: (status) => `Error al registrar factura (${status})`,
    });
  },

  async recordInvoicePayment(
    id: number,
    additionalPayment: number,
    isDemo: boolean,
    medioPago: MedioPago = 'EFECTIVO',
    notas?: string,
    currentUser?: Usuario | null
  ): Promise<Factura> {
    if (isDemo) {
      return demoStore.updateInvoicePayment(id, additionalPayment, medioPago, notas, currentUser);
    }

    await requestJson(`/factura/${id}/abonos`, {
      method: 'POST',
      requiresCsrf: true,
      body: {
        monto: additionalPayment,
        medioPago,
        notas: notas || null,
      },
      errorMessage: (status) => `Error al registrar abono (${status})`,
    });

    // Recuperar la factura actualizada
    return requestJson<Factura>(`/factura/obtener-factura-por-id/${id}`, {
      skipErrorBody: true,
      errorMessage: 'Error al recuperar factura actualizada tras registrar abono',
    });
  },

  async cancelInvoice(
    id: number,
    motivo: string,
    isDemo: boolean = false,
    currentUser?: Usuario | null
  ): Promise<Factura> {
    if (isDemo) {
      return demoStore.cancelInvoice(id, motivo, currentUser);
    }

    return requestJson<Factura>(`/factura/${id}/anular`, {
      method: 'POST',
      requiresCsrf: true,
      body: { motivo: motivo || null },
      errorMessage: (status) => `Error al anular factura (${status})`,
    });
  },

  // Diagnostic helper to test backend connectivity
  async checkBackendHealth(): Promise<{ online: boolean; message: string }> {
    try {
      const res = await fetchResource('/api/auth/csrf', { method: 'GET' });
      if (res.ok) {
        return { online: true, message: 'Servidor en línea' };
      }
      return { online: false, message: `El backend respondió con estado ${res.status}` };
    } catch {
      return {
        online: false,
        message: 'Sin conexión con el servidor.',
      };
    }
  },
};
