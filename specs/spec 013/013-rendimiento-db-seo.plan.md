# Plan de Implementación 013: Rendimiento, Evolución de Base de Datos, Java 21 LTS y SEO

Este plan organiza el trabajo en ondas compatibles con `.agents/harness/`, separando propiedad de archivos entre **Backend** y **Frontend** antes del cierre **QA**.

---

## Fase 1 (Onda 1 - Paralela): Migraciones/Base Backend y Optimización Core Frontend

### Sub-bloque 1A — Java 21, Flyway, Entidades, Índices y `Dockerfile` (`Worker Backend Core`)
**Archivos propiedad exclusiva:**
- `pom.xml`
- `Dockerfile`
- `src/main/resources/application.properties`
- `src/test/resources/application.properties`
- `src/test/resources/application-test.properties`
- `src/main/resources/db/migration/V1__baseline_schema.sql` *(nuevo)*
- `src/main/resources/db/migration/V2__indices_constraints_snapshot_auditoria.sql` *(nuevo)*
- `src/main/java/com/dunamis/makeup/entity/Usuario.java`
- `src/main/java/com/dunamis/makeup/entity/Marca.java`
- `src/main/java/com/dunamis/makeup/entity/Categoria.java`
- `src/main/java/com/dunamis/makeup/entity/Producto.java`
- `src/main/java/com/dunamis/makeup/entity/Factura.java`
- `src/main/java/com/dunamis/makeup/entity/DetalleFactura.java`
- `src/main/java/com/dunamis/makeup/dto/common/PageResponse.java` *(nuevo)*
- `src/main/java/com/dunamis/makeup/dto/factura/DetalleFacturaResponse.java`

**Acciones Técnicas:**
1. **`pom.xml` y `Dockerfile` (Java 21 + Flyway + JVM flags):**
   - Actualizar `<java.version>21</java.version>`.
   - Añadir `org.springframework.boot:spring-boot-starter-flyway`, `org.flywaydb:flyway-database-postgresql` (`runtime`) y `org.springframework.boot:spring-boot-starter-flyway-test` (`test`).
   - En `Dockerfile`: usar `maven:3.9.6-eclipse-temurin-21` y `eclipse-temurin:21-jre-jammy`, y actualizar `ENTRYPOINT` con `-XX:MaxRAMPercentage=75.0 -XX:+UseG1GC`.
2. **Propiedades (`application*.properties`):**
   - Producción: `spring.jpa.hibernate.ddl-auto=validate`, `spring.jpa.open-in-view=false`, `spring.flyway.enabled=true`, `spring.flyway.baseline-on-migrate=true`, `spring.flyway.baseline-version=1`.
   - Tests (`application.properties` y `application-test.properties`): pasar `spring.jpa.hibernate.ddl-auto=validate`, `spring.jpa.open-in-view=false`, `spring.flyway.enabled=true` (probando `V1` y `V2` reales en H2 `MODE=PostgreSQL`).
3. **Migraciones Flyway (`V1` y `V2`):**
   - `V1__baseline_schema.sql`: `CREATE TABLE IF NOT EXISTS` para las 7 tablas (`usuarios`, `marcas`, `categorias`, `producto`, `factura`, `detalle_factura`, `abono_factura`) compatible con PostgreSQL y H2.
   - `V2__indices_constraints_snapshot_auditoria.sql`: índices en `producto`, `factura`, `detalle_factura`, `abono_factura`; columnas `producto_nombre`, `producto_tono`, `marca_nombre` + *backfill* en `detalle_factura`; `created_at` / `updated_at` en `usuarios`, `marcas`, `categorias`, `producto`; restricciones `CHECK` (`cantidad >= 0`, `precio >= 0`, `monto > 0`, `saldo_pendiente IS NULL OR saldo_pendiente >= 0`).
4. **Entidades y DTOs:**
   - Añadir `createdAt` y `updatedAt` (`@PrePersist` / `@PreUpdate`) en `Usuario`, `Marca`, `Categoria`, `Producto`.
   - En `Factura.java`: añadir `@BatchSize(size = 50)` sobre `abonos` para evitar N+1 y `MultipleBagFetchException`.
   - En `DetalleFactura.java`: añadir `productoNombre`, `productoTono`, `marcaNombre`.
   - En `DetalleFacturaResponse.fromEntity()`: priorizar `detalle.getProductoNombre()` / `getProductoTono()` / `getMarcaNombre()` con fallback a `detalle.getProducto()`.
   - Crear `PageResponse<T>` (`items`, `page`, `size`, `totalElements`, `totalPages`, `hasNext`, `hasPrevious` con `PageResponse.from(Page<T>)`).

### Sub-bloque 1B — Hooks, Paginación UI, Assets y SEO Frontend (`Worker Frontend Core`)
**Archivos propiedad exclusiva:**
- `frontend/src/hooks/useDebouncedValue.ts` *(nuevo)*
- `frontend/src/components/PaginationControls.tsx` *(nuevo)*
- `frontend/public/robots.txt` *(nuevo)*
- `frontend/public/favicon.svg` *(reemplazar plantilla Vite por icono Rosewood Dunamis)*
- `frontend/public/icons.svg` *(eliminar)*
- `frontend/public/logo-dunamis.webp` *(optimizar si es posible o validar peso/dimensiones)*
- `frontend/index.html`
- `frontend/src/components/LoginScreen.tsx`
- `frontend/src/components/Sidebar.tsx`
- `frontend/src/components/MobileHeader.tsx`

**Acciones Técnicas:**
1. Crear `useDebouncedValue<T>(value, delayMs = 220)` seguro y liviano.
2. Crear `PaginationControls.tsx` accesible (botones Anterior/Siguiente, indicador de página y rango de resultados, oculto si `totalItems <= pageSize`).
3. Limpiar `frontend/public/`: eliminar `icons.svg`, crear `favicon.svg` Rosewood con inicial/emblema Dunamis, crear `robots.txt` (`User-agent: *\nDisallow: /`) y optimizar `logo-dunamis.webp` (p. ej. vía Pillow WebP si disponible sin degradar nitidez).
4. Actualizar `frontend/index.html`: `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />`, `<meta name="robots" content="noindex, nofollow" />`, `<meta name="description">`, `<meta name="theme-color" content="#944960" />`, Open Graph (`og:title`, `og:description`, `og:type`, `og:image`) y `<noscript>`.
5. Añadir `width`, `height` y `decoding="async"` a las imágenes `/logo-dunamis.webp` en `LoginScreen.tsx`, `Sidebar.tsx` y `MobileHeader.tsx`.

---

## Fase 2 (Onda 2 - Paralela): Servicios/Repos/Endpoints Backend y Code-Splitting/Paginación Frontend

*(Depende de Fase 1)*

### Sub-bloque 2A — Repositorios, `@EntityGraph`, Paginación y `CategoriasIniciales` (`Worker Backend Services`)
**Archivos propiedad exclusiva:**
- `src/main/java/com/dunamis/makeup/repository/ProductoRepository.java`
- `src/main/java/com/dunamis/makeup/repository/FacturaRepository.java`
- `src/main/java/com/dunamis/makeup/service/FacturaService.java`
- `src/main/java/com/dunamis/makeup/service/ProductoService.java`
- `src/main/java/com/dunamis/makeup/service/CategoriasIniciales.java`
- `src/main/java/com/dunamis/makeup/controller/FacturaController.java`
- `src/main/java/com/dunamis/makeup/controller/ProductoController.java`
- `docs/constitution.md`, `AGENTS.md`, `CODEX.md`, `README.md` *(actualizar Java 17 → Java 21 LTS y Specs hasta 013)*

**Acciones Técnicas:**
1. En `ProductoRepository.java`: añadir versiones paginadas (`Page<Producto> findByActivoTrueOrderByNombreAsc(Pageable pageable)`, `Page<Producto> findAllByOrderByNombreAsc(Pageable pageable)`) y consulta dirigida `findProductosConDatosPendientes()` (`WHERE p.categoria IS NULL OR p.tono IS NULL OR TRIM(p.tono) = ''`).
2. En `FacturaRepository.java`:
   - Aplicar `@EntityGraph(attributePaths = {"detalles", "detalles.producto", "detalles.producto.marca", "detalles.producto.categoria"})` a `findAllByOrderByFechaDescIdDesc`, `findByVendedorUsuarioIgnoreCaseOrderByFechaDescIdDesc`, `findById` y `findByIdAndVendedorUsuarioIgnoreCase`.
   - Añadir consultas paginadas con `@EntityGraph` (`Page<Factura> findAllBy(Pageable pageable)` / `Page<Factura> findByVendedorUsuarioIgnoreCase(String vendedorUsuario, Pageable pageable)`).
3. En `FacturaService.java`:
   - Poblar `detalle.setProductoNombre(...)`, `setProductoTono(...)`, `setMarcaNombre(...)` al crear factura en `crearFactura`.
   - Añadir `listarFacturasPaginado(boolean administrador, String vendedorUsuario, int page, int size)` retornando `PageResponse<FacturaResponse>`.
4. En `ProductoService.java`:
   - Añadir `buscarProductosPaginado(boolean incluirInactivos, int page, int size)` retornando `PageResponse<ProductoResponse>`.
5. En `CategoriasIniciales.java`:
   - Reemplazar las 2 llamadas `productoRepository.findAll()` por 1 sola consulta `productoRepository.findProductosConDatosPendientes()`.
6. En `ProductoController.java` y `FacturaController.java`:
   - Exponer `GET /producto/paginado` (`ADMIN` si `incluirInactivos=true`, `PageResponse<ProductoResponse>`) y `GET /factura/paginado` (`PageResponse<FacturaResponse>`, respetando segregación RBAC).
7. Actualizar documentación de stack (`Java 21 LTS`) en `docs/constitution.md`, `AGENTS.md`, `CODEX.md` y `README.md`.

### Sub-bloque 2B — Code-Splitting, Carga Selectiva, Debounce y Paginación UI (`Worker Frontend Views`)
**Archivos propiedad exclusiva:**
- `frontend/src/App.tsx`
- `frontend/src/components/InvoiceHistoryView.tsx`
- `frontend/src/components/MonthlySalesView.tsx`
- `frontend/src/components/InvoiceDetailModal.tsx`
- `frontend/src/components/ProductTable.tsx`
- `frontend/src/components/ProductGrid.tsx`
- `frontend/src/utils/__tests__/performancePagination.test.ts` *(nuevo)*
- `frontend/package.json` *(solo actualizar `"test"` sin nuevas dependencias)*

**Acciones Técnicas:**
1. En `App.tsx`:
   - Convertir `InvoiceHistoryView`, `MonthlySalesView`, `BrandManagementView`, `CategoryManagementView`, `ProductModal`, `QuickSaleModal`, `InvoiceDetailModal`, `BrandManagementModal` y `CategoryManagementModal` a `React.lazy(...)` con `<Suspense fallback={...}>`.
   - Extraer helper `refreshInventorySlice(isDemoMode, activeUser, incluirInactivosOverride?)` que actualice únicamente `products`, `lowStockProducts` y `totalInventory` (solo si `ADMIN`), usándolo en `handleQuickAdjustStock`, `handleRestock`, `handleSaveProduct`, `handleDeleteProduct` y `handleReactivateProduct`. Para `handleQuickSale`, actualizar inventario + `invoices` sin re-consultar marcas, categorías ni `/csrf` innecesario.
   - Aplicar `useDebouncedValue(searchQuery, 220)` en `filteredProducts` y paginación local (24 ítems por página con `PaginationControls` y reset a página 1 al cambiar búsqueda/categoría/marca/stock).
2. En `InvoiceHistoryView.tsx`, `MonthlySalesView.tsx` e `InvoiceDetailModal.tsx`:
   - Reemplazar el `import { downloadInvoicePDF } from '../services/pdfGenerator'` estático por `const { downloadInvoicePDF } = await import('../services/pdfGenerator')` dentro de `handleDownloadPDF`.
   - Añadir `useDebouncedValue` y `PaginationControls` (20 facturas por página) en `InvoiceHistoryView.tsx` y `MonthlySalesView.tsx`.
3. Crear `frontend/src/utils/__tests__/performancePagination.test.ts` validando paginación y `PaginationControls` (`renderToStaticMarkup`), verificando estáticamente que `App.tsx` usa `React.lazy`, y registrándolo en `"test"` de `frontend/package.json`.

---

## Fase 3 (Onda 3 - QA & Review): Tests Backend Flyway/Snapshot/Paginación y Gate Completo
**Archivos propiedad de QA:**
- `src/test/java/com/dunamis/makeup/service/Spec013PerformanceDbIntegrationTest.java` *(nuevo)*
- `src/test/java/com/dunamis/makeup/dto/factura/FacturaDtoTest.java`

**Acciones Técnicas:**
1. Crear `Spec013PerformanceDbIntegrationTest.java`:
   - Verificar que Flyway ejecutó `V1` y `V2` en H2 (`flyway_schema_history`) y que `hibernate.ddl-auto=validate` arrancó sin errores.
   - Verificar que modificar el nombre/tono/marca de un `Producto` después de facturado NO altera `DetalleFacturaResponse` de facturas previas (snapshot histórico).
   - Verificar `GET /producto/paginado` (including guard `403` para `VENDEDOR` con `incluirInactivos=true`) y `GET /factura/paginado` (segregación `VENDEDOR` vs `ADMIN`).
2. Confirmar que `npm --prefix frontend run build` genera chunk principal `< 500 kB` sin warnings.
3. Ejecutar `powershell -ExecutionPolicy Bypass -File .agents/harness/scripts/verify_gate.ps1 -Gate full` confirmando estado `APROBADO`.
