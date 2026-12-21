# Tareas de Implementación 013: Rendimiento, Evolución de Base de Datos, Java 21 LTS y SEO

## Onda 1 — Backend Core & Frontend Core (Paralela)
- [ ] Actualizar `pom.xml` a Java 21 LTS y agregar `spring-boot-starter-flyway`, `flyway-database-postgresql` y `spring-boot-starter-flyway-test`
- [ ] Actualizar `Dockerfile` a Eclipse Temurin 21 y añadir flags JVM (`-XX:MaxRAMPercentage=75.0 -XX:+UseG1GC`)
- [ ] Configurar Flyway (`baseline-on-migrate=true`, `baseline-version=1`), `ddl-auto=validate` y `spring.jpa.open-in-view=false` en `application*.properties`
- [ ] Crear migraciones `V1__baseline_schema.sql` y `V2__indices_constraints_snapshot_auditoria.sql` (índices, `CHECK` constraints, snapshot en `detalle_factura`, `created_at`/`updated_at`)
- [ ] Añadir `createdAt`/`updatedAt` en `Usuario`, `Marca`, `Categoria`, `Producto`; `@BatchSize(size = 50)` en `Factura.abonos`; snapshot en `DetalleFactura` + `DetalleFacturaResponse`; y crear `PageResponse<T>`
- [ ] Crear `useDebouncedValue.ts` y `PaginationControls.tsx` en Frontend
- [ ] Limpiar `frontend/public/` (eliminar `icons.svg`, crear `favicon.svg` Rosewood, crear `robots.txt`, revisar `logo-dunamis.webp`) y actualizar metadatos SEO / `<noscript>` en `frontend/index.html` + `width`/`height`/`decoding="async"` en `LoginScreen.tsx`, `Sidebar.tsx`, `MobileHeader.tsx`

## Onda 2 — Servicios Backend & Code-Splitting Frontend (Paralela)
- [ ] Añadir `@EntityGraph`, consultas paginadas y consulta dirigida `findProductosConDatosPendientes()` en `FacturaRepository.java` y `ProductoRepository.java`
- [ ] Poblar snapshot histórico en `FacturaService.crearFactura`, añadir `listarFacturasPaginado` / `buscarProductosPaginado`, optimizar `CategoriasIniciales.java` y exponer `GET /producto/paginado` + `GET /factura/paginado`
- [ ] Actualizar documentación de stack (`Java 21 LTS`) en `docs/constitution.md`, `AGENTS.md`, `CODEX.md` y `README.md`
- [ ] Aplicar `React.lazy()` + `<Suspense>` en `App.tsx`, recargas selectivas en lugar de cascada de 7 requests, *debounce* de búsqueda y paginación UI de inventario
- [ ] Cambiar importación de `pdfGenerator.ts` a `import()` dinámico en `InvoiceHistoryView.tsx`, `MonthlySalesView.tsx` e `InvoiceDetailModal.tsx`, y añadir *debounce* + paginación UI en historial/reporte mensual
- [ ] Crear `frontend/src/utils/__tests__/performancePagination.test.ts` y registrarlo en `"test"` de `frontend/package.json`

## Onda 3 — QA y Review (`Worker QA`)
- [ ] Crear `Spec013PerformanceDbIntegrationTest.java` (Flyway `V1`/`V2`, snapshot histórico inmutable y endpoints `/paginado`)
- [ ] Verificar que `npm --prefix frontend run build` emita chunk principal `< 500 kB` sin warnings de tamaño
- [ ] Ejecutar `powershell -ExecutionPolicy Bypass -File .agents/harness/scripts/verify_gate.ps1 -Gate full` y confirmar estado `APROBADO`
