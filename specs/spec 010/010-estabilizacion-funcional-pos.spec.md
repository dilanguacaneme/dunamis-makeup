# Especificación 010: Estabilización Funcional, Contratos POS y Cobertura Frontend

## 1. Propósito y Contexto
- **QUÉ:** Resolver los defectos funcionales, discrepancias de contrato y brechas de pruebas automatizadas detectadas en la auditoría integral ([auditoria-integral-dunamis-makeup.md](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/docs/auditoria-integral-dunamis-makeup.md)):
  1. Reparar la prueba fallida en `demoStore.test.ts` y blindar `demoStore.createInvoice` contra stock negativo por líneas repetidas y paridad de abono inicial.
  2. Corregir el filtro por fecha en `InvoiceHistoryView.tsx` (soporte de timestamps ISO con hora) y excluir facturas anuladas de las métricas y listados activos en `MonthlySalesView.tsx`.
  3. Exponer `productoTono` y `marcaNombre` en `DetalleFacturaResponse.java` y `demoData.ts` para que `InvoiceDetailModal.tsx` y `pdfGenerator.ts` cumplan completamente la Spec 009 (RF-015/RF-016).
  4. Habilitar la selección de `medioPagoInicial` y `notasPago`, la consolidación de cantidades repetidas y el cálculo limpio de `abonoParcialMonto` en `QuickSaleModal.tsx`.
  5. Garantizar limpieza completa de estado en `handleLogout` y eliminar el fallback silencioso hacia `demoStore` al consultar categorías en modo conectado (`App.tsx`).
  6. Añadir cobertura de pruebas automatizadas en el frontend para `api.ts` y `LoginScreen.tsx` (cerrando el DoD §2 de Spec 001 y Principio 9 de la Constitución) sin introducir dependencias externas en `package.json`.
- **POR QUÉ:** Aunque el backend pasa 209 pruebas, el frontend presenta actualmente 1 prueba unitaria rota en `demoStore.test.ts`, defectos funcionales visibles en reportes y filtros de facturas, omisión del tono cosmético en facturas/PDF y ausencia de pruebas automatizadas sobre la capa HTTP (`api.ts`) y la pantalla de acceso (`LoginScreen.tsx`).

---

## 2. Requisitos Funcionales (Sintaxis EARS)

### Paridad Transaccional y Pruebas de `demoStore`
- **RF-001 (Ubiquitous):** La suite `demoStore.test.ts` deberá consultar la referencia del producto en detalles de factura mediante compatibilidad `productoId ?? producto?.id` sin relajar ni omitir ninguna aserción de restitución de stock ni de anulación.
  - *Por qué:* Cumple el Principio 9 de la Constitución y la regla 6 de `AGENTS.md`, dejando el 100% de las pruebas existentes en verde.

- **RF-002 (Event-driven):** Cuando `demoStore.createInvoice` reciba un arreglo `detalles` con múltiples líneas que referencien el mismo `producto.id`, deberá consolidar la cantidad total solicitada por producto durante la fase de validación antes de descontar existencias, rechazando la operación completa si el total acumulado supera el stock disponible.
  - *Por qué:* Replica exactamente el comportamiento atómico de `FacturaService.crearFactura` e impide existencias negativas en modo demo (Principio 4 de la Constitución).

- **RF-003 (Event-driven):** Cuando `demoStore.createInvoice` registre una venta en estado `PAGADA`, `PARCIAL` o `ABONO_PARCIAL` con monto abonado mayor a cero, deberá generar el registro inicial correspondiente en `factura.abonos` con `medioPago` (default `'EFECTIVO'`), `notas`, `monto`, `fecha` y `usuarioRegistro`.
  - *Por qué:* Mantiene paridad contable con el historial de abonos persistido en el backend Spring Boot.

---

### Filtros, Reportes Mensuales y Exclusión de Anuladas
- **RF-004 (Event-driven):** Cuando la usuaria seleccione una fecha (`YYYY-MM-DD`) en `InvoiceHistoryView.tsx`, el filtro deberá comparar los primeros 10 caracteres de `invoice.fecha` (`YYYY-MM-DD`) en lugar de exigir igualdad exacta de cadena, funcionando de manera idéntica para fechas ISO con componente horario (`LocalDateTime` del backend o `toISOString()` de `demoStore`) y fechas cortas históricas.
  - *Por qué:* Restablece la búsqueda por fecha sobre ventas reales en producción y nuevas ventas demo.

- **RF-005 (State-driven):** Mientras `MonthlySalesView.tsx` calcule los indicadores financieros del periodo (`facturado`, `recaudado`, `saldo`, `ticketPromedio`, `porcentajeRecaudo` y contadores por estado), deberá excluir toda factura con `anulada === true` para que las ventas anuladas no inflen el recaudo ni la facturación mensual.
  - *Por qué:* Mantiene coherencia contable con `InvoiceHistoryView.tsx` y con la naturaleza no comercial de una factura anulada.

- **RF-006 (State-driven):** Mientras `MonthlySalesView.tsx` liste facturas en su tabla, deberá ocultar por defecto las facturas anuladas en los estados comerciales y proveer la opción de filtro `ANULADA` con su badge `Anulada` distintivo en `getPaymentBadge`.
  - *Por qué:* Homogeneiza la experiencia de consulta y auditoría entre historial de facturas y reporte mensual.

---

### Tono y Marca en Detalle de Factura y PDF (Cierre de Spec 009 RF-015)
- **RF-007 (Ubiquitous):** El DTO `DetalleFacturaResponse` en backend deberá incluir los campos `productoTono` (`String`, `"NO_APLICA"` si es nulo o en blanco o si `producto` es nulo) y `marcaNombre` (`String`, `null` si el producto o su marca son nulos), manteniendo un constructor de compatibilidad para los 6 campos previos y todos los nombres de campos existentes.
  - *Por qué:* Expone la información cosmética necesaria para facturas y PDFs sin romper contratos existentes ni exponer entidades JPA (Principios 2 y 12).

- **RF-008 (Ubiquitous):** Los detalles de factura generados en `demoData.ts` (`INITIAL_DEMO_INVOICES` y `demoStore.createInvoice`) deberán incluir `productoTono` y `marcaNombre` poblados desde el producto asociado.
  - *Por qué:* Garantiza simetría exacta entre modo conectado y modo demostración.

- **RF-009 (State-driven):** Mientras una línea de factura posea `productoTono` (o `producto?.tono` heredado) distinto de `"NO_APLICA"`, tanto `InvoiceDetailModal.tsx` como `pdfGenerator.ts` deberán renderizar el formato `<Nombre del Producto> (Tono <número>)` y mostrar la marca cuando `marcaNombre` (o `producto?.marca?.nombre`) esté presente; cuando el tono sea `"NO_APLICA"`, no se mostrará etiqueta de tono.
  - *Por qué:* Cierra el requisito RF-015/RF-016 de la Spec 009 en ambos modos de ejecución.

---

### Punto de Venta (`QuickSaleModal.tsx`) y Ciclo de Sesión (`App.tsx`)
- **RF-010 (Ubiquitous):** El componente `QuickSaleModal.tsx` deberá permitir seleccionar `medioPagoInicial` (`EFECTIVO`, `TRANSFERENCIA`, `NEQUI`, `DAVIPLATA`, `TARJETA`, `OTRO`, con `'EFECTIVO'` predeterminado) e ingresar opcionalmente `notasPago` (máximo 255 caracteres) cuando el estado de pago sea `PAGADA`, `PARCIAL` o `ABONO_PARCIAL`, enviándolos en `FacturaInput`.
  - *Por qué:* Desbloquea la capacidad ya implementada en `CrearFacturaRequest` y `FacturaService` del backend.

- **RF-011 (Event-driven):** Cuando el usuario seleccione el estado **"Abono Parcial"** en `QuickSaleModal.tsx` y borre el campo numérico (`abonoParcialMonto === ''`), `valorAbonadoCalculado` deberá evaluarse como `0` en la vista previa y bloquear el envío con el mensaje de validación correspondiente hasta que se ingrese un monto estrictamente mayor que `0` y menor que el total; asimismo, al validar existencias antes de enviar, deberá consolidar cantidades por `productoId`.
  - *Por qué:* Evita mostrar un 50% fantasma cuando el campo está vacío y previene errores por líneas duplicadas.

- **RF-012 (Event-driven):** Cuando el usuario ejecute `handleLogout` en `App.tsx`, la aplicación deberá limpiar también `categories` (`[]`), restablecer `activeTab` a `'inventory'` y `showInactiveProducts` a `false`.
  - *Por qué:* Impide fugas visuales de estado entre sesiones de usuarios `ADMIN` y `VENDEDOR`.

- **RF-013 (Unwanted behavior):** Si `inventoryApi.getCategories(false)` falla en modo conectado (`isDemo === false`), `App.tsx` no deberá sustituir silenciosamente la respuesta por `demoStore.getCategories()`; deberá propagar el error (manejar `401` cerrando sesión o mostrar `ErrorBanner`) para evitar mezclar IDs ficticios con la base de datos real.
  - *Por qué:* Protege la integridad referencial en operaciones de creación y edición de productos en producción.

---

### Cobertura Automatizada Frontend (`api.ts` y `LoginScreen.tsx`)
- **RF-014 (Ubiquitous):** El frontend deberá contar con pruebas automatizadas ejecutables mediante `npm --prefix frontend test` (utilizando `node --test --experimental-strip-types` sin añadir dependencias externas en `package.json`) que verifiquen:
  - `inventoryApi.ensureCsrf()` y `inventoryApi.login()` (envío JSON, cabecera `X-XSRF-TOKEN`, manejo de errores `401`/`400`/red).
  - `inventoryApi.createInvoice()` (mapeo `'PARCIAL'` → `'ABONO_PARCIAL'`, envío de `medioPagoInicial` y `notasPago`).
  - `LoginScreen.tsx` (renderizado inicial de formulario, botón de acceso demo y estados de validación).
  - *Por qué:* Cumple el *Definition of Done* §2 de la Spec 001 y el Principio 9 de la Constitución sin violar el control de dependencias (`AGENTS.md` #4).

---

## 3. Fuera de Alcance
Los siguientes elementos pertenecen a specs posteriores del roadmap ([roadmap-specs-auditoria.md](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/docs/roadmap-specs-auditoria.md)) y quedan explícitamente excluidos de la Spec 010:
1. Cambios de cookies, `@EnableMethodSecurity`, bloqueos pesimistas/optimistas de concurrencia o rate limiting en login (`spec 011`).
2. Remodelación de `theme.css`, contrastes WCAG AA, focus-trap en modales o `@media print` (`spec 012`).
3. Migración a Flyway, índices de PostgreSQL, `BigDecimal`, `@EntityGraph`, paginación, `React.lazy` o SEO (`spec 013`).
4. Gestión/CRUD de usuarios vendedores.

---

## 4. Casos Límite y Consideraciones de Compatibilidad (Brownfield)
1. **Facturas históricas en DB:** En registros donde `detalle.getProducto()` sea `null` o no tenga marca asignada, `DetalleFacturaResponse.fromEntity()` retornará `productoTono = "NO_APLICA"` y `marcaNombre = null` sin lanzar `NullPointerException`.
2. **Facturas en `localStorage` previas en modo demo:** Si el navegador conserva facturas en `dunamis_demo_invoices_v3` sin `productoTono` ni `marcaNombre`, la UI (`InvoiceDetailModal.tsx` y `pdfGenerator.ts`) deberá tolerar su ausencia mostrando el nombre del producto sin etiqueta de tono.
3. **Pendiente con monto de pago:** Cuando en `QuickSaleModal.tsx` se elija `PENDIENTE`, el selector de `medioPagoInicial` y `notasPago` deberá ocultarse o no enviarse como pago efectuado (`valorAbonado = 0`).

---

## 5. Criterios de Finalización (Definition of Done)
1. **Backend:**
   - `.\mvnw.cmd test` ejecuta y pasa el 100% de las pruebas existentes más las nuevas aserciones de `productoTono` y `marcaNombre` en `FacturaDtoTest` y `FacturaIntegrationTest`.
2. **Frontend:**
   - `npm --prefix frontend test` ejecuta `demoStore.test.ts`, `api.test.ts` y `loginScreen.test.ts` con **0 fallos**.
   - `npm --prefix frontend run lint` reporta **0 errores y 0 advertencias**.
   - `npm --prefix frontend run build` (`tsc -b && vite build`) compila sin errores de TypeScript.
3. **Validación Manual / Paridad:**
   - Filtrado por fecha en `InvoiceHistoryView` funciona con formato ISO con hora.
   - Anular una factura la excluye de métricas en `MonthlySalesView`.
   - Comprobante modal y PDF descargado muestran `<Nombre> (Tono X)` y marca tanto en modo conectado como en modo demo.
