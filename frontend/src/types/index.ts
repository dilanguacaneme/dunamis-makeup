export type CategoriaProducto = 'ROSTRO' | 'CEJAS' | 'LABIOS' | 'OJOS' | string;

export interface Categoria {
  id: number;
  nombre: string;
  activa?: boolean;
}

export interface CategoriaInput {
  nombre: string;
  activa?: boolean;
}

export interface Marca {
  id: number;
  nombre: string;
  activa?: boolean;
}

export interface MarcaInput {
  nombre: string;
  activa?: boolean;
}

export interface Producto {
  id: number;
  nombre: string;
  precio: number;
  cantidad: number;
  totalProducto?: number;
  categoria: Categoria | CategoriaProducto;
  categoriaId?: number;
  marca?: Marca | null;
  tono?: string;
  activo?: boolean;
}

export interface ProductoInput {
  nombre: string;
  precio: number;
  cantidad: number;
  categoria?: Categoria | CategoriaProducto;
  categoriaId?: number;
  marca?: {
    id: number;
  };
  tono?: string;
  activo?: boolean;
}

export interface FacturaDetalleInput {
  producto: {
    id: number;
  };
  cantidad: number;
}

export type EstadoPagoFactura = 'PAGADA' | 'PARCIAL' | 'PENDIENTE' | 'ABONO_PARCIAL' | 'SIN_REGISTRO';

export type MedioPago = 'EFECTIVO' | 'TRANSFERENCIA' | 'NEQUI' | 'DAVIPLATA' | 'TARJETA' | 'OTRO';

export interface AbonoFactura {
  id?: number;
  facturaId?: number;
  monto: number;
  fecha?: string;
  medioPago: MedioPago;
  notas?: string | null;
  usuarioRegistro?: string;
}

export interface FacturaInput {
  cliente: string;
  telefonoCliente?: string;
  detalles: FacturaDetalleInput[];
  estadoPago?: EstadoPagoFactura;
  valorAbonado?: number;
  medioPagoInicial?: MedioPago;
  notasPago?: string;
}

export interface DetalleFactura {
  id?: number;
  productoId?: number;
  productoNombre?: string;
  productoTono?: string;
  marcaNombre?: string | null;
  precioUnitario?: number;
  producto?: Producto;
  cantidad: number;
  subtotal: number;
}

export interface Factura {
  id: number;
  cliente: string;
  telefonoCliente?: string | null;
  vendedorNombre?: string | null;
  vendedorUsuario?: string | null;
  fecha?: string;
  total: number;
  detalles?: DetalleFactura[];
  estadoPago?: EstadoPagoFactura;
  valorAbonado?: number;
  saldoPendiente?: number;
  anulada?: boolean;
  fechaAnulacion?: string | null;
  motivoAnulacion?: string | null;
  abonos?: AbonoFactura[];
}

export interface Usuario {
  username: string;
  fullName: string;
  role: 'ADMIN' | 'VENDEDOR';
}

export type FilterCategory = 'TODAS' | CategoriaProducto;

export type FilterStock = 'TODOS' | 'AGOTADOS' | 'DISPONIBLES';

export type FilterPaymentStatus = 'TODOS' | EstadoPagoFactura | 'ANULADA';

export type ViewMode = 'table' | 'grid';

export type ActiveTab = 'inventory' | 'categories' | 'brands' | 'invoices' | 'monthly-sales';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  message: string;
}

export interface ErrorResponse {
  error: string;
  message: string;
  timestamp: number;
}

export interface CsrfResponse {
  ready: boolean;
}
