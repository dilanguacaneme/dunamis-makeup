# Tareas de Implementación 010: Estabilización Funcional, Contratos POS y Cobertura Frontend

## Onda 1 — Backend (`Worker Backend`)
- [ ] Agregar `productoTono` y `marcaNombre` a `DetalleFacturaResponse.java` con constructor de compatibilidad y fallbacks seguros (`"NO_APLICA"` y `null`)
- [ ] Actualizar `FacturaDtoTest.java` para validar mapeo de `productoTono`, `marcaNombre` y tolerancia a `null`
- [ ] Actualizar `FacturaIntegrationTest.java` para verificar `productoTono` y `marcaNombre` en creación y consulta de facturas
- [ ] Ejecutar `.\mvnw.cmd test` y confirmar 100% de pruebas en verde

## Onda 1 — Frontend (`Worker Frontend`)
- [ ] Agregar `productoTono?: string` y `marcaNombre?: string | null` a `DetalleFactura` en `frontend/src/types/index.ts`
- [ ] Actualizar `INITIAL_DEMO_INVOICES` y `demoStore.createInvoice` en `frontend/src/services/demoData.ts` (consolidación de stock en líneas repetidas, `productoTono`/`marcaNombre`, y abono inicial en `abonos`)
- [ ] Corregir `demoStore.test.ts:307` (`productoId ?? producto?.id`) y añadir pruebas para líneas duplicadas e historial de abonos iniciales
- [ ] Corregir filtro por fecha en `InvoiceHistoryView.tsx` comparando prefijo `YYYY-MM-DD`
- [ ] Excluir facturas anuladas de métricas y listados activos en `MonthlySalesView.tsx`, añadiendo soporte de estado `Anulada`
- [ ] Actualizar `InvoiceDetailModal.tsx` y `pdfGenerator.ts` para leer `productoTono ?? producto?.tono` y `marcaNombre ?? producto?.marca?.nombre`
- [ ] Añadir selector de `medioPagoInicial`, campo `notasPago`, consolidación de líneas duplicadas y fix de `abonoParcialMonto === ''` en `QuickSaleModal.tsx`
- [ ] Limpiar `categories`, `activeTab` y `showInactiveProducts` en `handleLogout`, y retirar fallback silencioso de `getCategories` en `App.tsx`
- [ ] Crear `frontend/src/services/__tests__/api.test.ts` (pruebas unitarias con mock de `fetch` y cookies para `ensureCsrf`, `login`, `createInvoice`)
- [ ] Crear `frontend/src/components/__tests__/loginScreen.test.ts` (verificación de renderizado y estructura accesible de `LoginScreen`)
- [ ] Actualizar el script `"test"` de `frontend/package.json` (sin nuevas dependencias) para ejecutar las 3 suites

## Onda 2 — QA y Review (`Worker QA`)
- [ ] Ejecutar `npm --prefix frontend test` y validar 0 fallos
- [ ] Ejecutar `npm --prefix frontend run lint` y `npm --prefix frontend run build` sin errores ni advertencias
- [ ] Ejecutar `powershell -ExecutionPolicy Bypass -File .agents/harness/scripts/verify_gate.ps1 -Gate full` y verificar estado `APROBADO`
- [ ] Confirmar paridad funcional entre modo conectado y modo demostración según todos los RF de la Spec 010
