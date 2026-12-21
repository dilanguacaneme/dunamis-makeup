# Plan de Implementación 010: Estabilización Funcional, Contratos POS y Cobertura Frontend

Este plan organiza el trabajo en ondas compatibles con el harness multi-agente (`.agents/harness/`), separando estrictamente la propiedad de archivos entre **Backend** y **Frontend** antes de la fase de **QA**.

---

## Fase 1 (Onda 1 - Backend): Contrato `DetalleFacturaResponse` y Pruebas
**Archivos propiedad de Backend:**
- `src/main/java/com/dunamis/makeup/dto/factura/DetalleFacturaResponse.java`
- `src/test/java/com/dunamis/makeup/dto/factura/FacturaDtoTest.java`
- `src/test/java/com/dunamis/makeup/controller/FacturaIntegrationTest.java`

### Acciones Técnicas
1. **Actualizar `DetalleFacturaResponse.java`:**
   - Añadir `String productoTono` y `String marcaNombre` al `record DetalleFacturaResponse`:
     ```java
     public record DetalleFacturaResponse(
         Long id,
         Long productoId,
         String productoNombre,
         String productoTono,
         String marcaNombre,
         Double precioUnitario,
         Integer cantidad,
         Double subtotal
     )
     ```
   - Agregar constructor secundario de 6 parámetros (`id, productoId, productoNombre, precioUnitario, cantidad, subtotal`) delegando con `"NO_APLICA"` y `null` para no romper código/tests existentes.
   - En `fromEntity(DetalleFactura detalle)`:
     - Resolver `prodTono`: si `detalle.getProducto() != null && detalle.getProducto().getTono() != null && !detalle.getProducto().getTono().isBlank()`, usar ese valor; de lo contrario `"NO_APLICA"`.
     - Resolver `marcaNombre`: si `detalle.getProducto() != null && detalle.getProducto().getMarca() != null`, usar `detalle.getProducto().getMarca().getNombre()`; de lo contrario `null`.
2. **Pruebas Backend:**
   - En `FacturaDtoTest.java`: validar mapeo de `productoTono`, `marcaNombre` y fallback defensivo cuando `producto` o `marca` son `null`.
   - En `FacturaIntegrationTest.java`: verificar en `POST /factura/crear` y `GET /factura/obtener-factura-por-id/{id}` que `detalles[0].productoTono` y `detalles[0].marcaNombre` se serializan correctamente.

---

## Fase 2 (Onda 1 - Frontend): Corrección de Bugs, Paridad `demoStore` y Cobertura de Tests
**Archivos propiedad de Frontend:**
- `frontend/src/types/index.ts`
- `frontend/src/services/demoData.ts`
- `frontend/src/services/__tests__/demoStore.test.ts`
- `frontend/src/services/__tests__/api.test.ts` *(nuevo)*
- `frontend/src/components/__tests__/loginScreen.test.ts` *(nuevo)*
- `frontend/src/components/InvoiceHistoryView.tsx`
- `frontend/src/components/MonthlySalesView.tsx`
- `frontend/src/components/QuickSaleModal.tsx`
- `frontend/src/components/InvoiceDetailModal.tsx`
- `frontend/src/services/pdfGenerator.ts`
- `frontend/src/App.tsx`
- `frontend/package.json` *(solo actualizar el comando `"test"` sin añadir dependencias)*

### Acciones Técnicas
1. **Tipos (`frontend/src/types/index.ts`):**
   - Añadir `productoTono?: string;` y `marcaNombre?: string | null;` a `DetalleFactura`.
2. **Paridad en `demoData.ts` y reparación de `demoStore.test.ts`:**
   - En `INITIAL_DEMO_INVOICES`: añadir `productoTono` y `marcaNombre` a cada línea de detalle desde `INITIAL_DEMO_PRODUCTS`.
   - En `demoStore.createInvoice`:
     - Consolidar cantidades por `item.producto.id` en un `Map<number, number>` antes de validar `product.cantidad < cantidadTotal`, garantizando atomicidad ante líneas repetidas.
     - Poblar `productoTono: product.tono || 'NO_APLICA'` y `marcaNombre: product.marca?.nombre || null` en `detallesProcesados`.
     - Si `estadoPago === 'PAGADA'` o `'PARCIAL'`/`'ABONO_PARCIAL'` con `valorAbonado > 0`, poblar `abonos: [{ id, facturaId, monto: valorAbonado, fecha, medioPago: input.medioPagoInicial || 'EFECTIVO', notas: input.notasPago || null, usuarioRegistro }]`.
   - En `demoStore.test.ts`:
     - Corregir línea `307` usando `const prodId = (inv.detalles![0].productoId ?? inv.detalles![0].producto?.id)!;`.
     - Añadir tests para: (a) rechazo de venta con líneas duplicadas del mismo producto que exceden stock sin descontar existencias, (b) registro de `abonos` iniciales y `productoTono`/`marcaNombre` en `createInvoice`.
3. **Filtro de fecha y Reporte Mensual:**
   - En `InvoiceHistoryView.tsx`: reemplazar `if (inv.fecha !== dateFilter)` por `const invDateOnly = (inv.fecha || '').slice(0, 10); if (invDateOnly !== dateFilter) return false;`.
   - En `MonthlySalesView.tsx`:
     - Añadir `anuladasCount` y excluir facturas con `inv.anulada === true` de `monthInvoices` cuando `paymentFilter !== 'ANULADA'` (y en todo caso excluir `inv.anulada` de `monthlyTotals`).
     - Añadir manejo de `invoice.anulada` en `getPaymentBadge` (badge `Anulada`) y opción en el `<select>` de filtro cuando `anuladasCount > 0`.
4. **Tono y Marca en Modal y PDF:**
   - En `InvoiceDetailModal.tsx`: leer `const tono = detalle.productoTono ?? detalle.producto?.tono;` y `const marcaNombre = detalle.marcaNombre ?? detalle.producto?.marca?.nombre;`.
   - En `pdfGenerator.ts`: leer `const rawTono = det.productoTono ?? det.producto?.tono;` y mostrar ` (Tono ${rawTono})` cuando `rawTono && rawTono !== 'NO_APLICA'`.
5. **POS (`QuickSaleModal.tsx`) y Sesión (`App.tsx`):**
   - En `QuickSaleModal.tsx`:
     - Consolidar cantidades por `productId` antes de validar `cantidadTotal > prod.cantidad`.
     - Corregir `valorAbonadoCalculado`: si `estadoPago` es `PARCIAL`/`ABONO_PARCIAL` y `abonoParcialMonto === ''`, evaluar como `0` (en lugar de `Math.round(totalFactura / 2)`).
     - Agregar select `medioPagoInicial` (`EFECTIVO`, `TRANSFERENCIA`, `NEQUI`, `DAVIPLATA`, `TARJETA`, `OTRO`) y campo opcional `notasPago` (máx. 255 caracteres) visibles cuando `estadoPago !== 'PENDIENTE'`, enviándolos en `FacturaInput`.
   - En `App.tsx`:
     - En `handleLogout`: añadir `setCategories([])`, `setActiveTab('inventory')` y `setShowInactiveProducts(false)`.
     - En `loadData`: retirar `.catch(() => demoStore.getCategories())` en `inventoryApi.getCategories(currentDemoState)` para que errores `401` o de servidor sean manejados por el `try/catch` principal.
6. **Tests Automatizados Frontend (sin dependencias externas):**
   - `frontend/src/services/__tests__/api.test.ts`: usando `node:test`, `node:assert/strict` y mocks ligeros de `globalThis.fetch` y `document.cookie`, probar `ensureCsrf()`, `login()` (envío JSON + cabecera `X-XSRF-TOKEN` + `ApiError` en 401), y `createInvoice()` (normalización `PARCIAL` → `ABONO_PARCIAL`, `medioPagoInicial`, `notasPago`).
   - `frontend/src/components/__tests__/loginScreen.test.ts`: usando `react-dom/server` (`renderToStaticMarkup`), verificar que `LoginScreen` renderiza el formulario de acceso (`login-screen-username`, `login-screen-password`, botón `Iniciar Sesión` y acceso demo) sin errores.
   - Actualizar el script `"test"` en `frontend/package.json` para ejecutar los tres archivos de test con `node --test --experimental-strip-types`.

---

## Fase 3 (Onda 2 - QA & Review): Verificación Cruzada y Gate Completo
1. Ejecutar `.\mvnw.cmd test` y confirmar 0 fallos.
2. Ejecutar `npm --prefix frontend test` y confirmar 0 fallos en las 3 suites (`demoStore.test.ts`, `api.test.ts`, `loginScreen.test.ts`).
3. Ejecutar `powershell -ExecutionPolicy Bypass -File .agents/harness/scripts/verify_gate.ps1 -Gate full` y verificar salida `APROBADO`.
4. Revisar `git diff` contra `docs/constitution.md` y criterios de aceptación de la Spec 010.
