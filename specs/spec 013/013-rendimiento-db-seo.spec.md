# Especificación 013: Rendimiento, Evolución de Base de Datos, Java 21 LTS y SEO

## 1. Propósito y Contexto
- **QUÉ:** Resolver los cuellos de botella de rendimiento en frontend y backend, versionar de forma segura la evolución del esquema PostgreSQL, actualizar el runtime a Java 21 LTS y completar la configuración SEO/activos web ([auditoria-integral-dunamis-makeup.md](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/docs/auditoria-integral-dunamis-makeup.md), [roadmap-specs-auditoria.md](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/docs/roadmap-specs-auditoria.md)):
  1. Incorporar **Flyway** (`spring-boot-starter-flyway` + `flyway-database-postgresql` + `spring-boot-starter-flyway-test`, aprobado explícitamente bajo `AGENTS.md` #4) pasando `spring.jpa.hibernate.ddl-auto` a `validate` con `baseline-on-migrate=true` para bases de datos PostgreSQL existentes.
  2. Crear migraciones versionadas (`V1__baseline_schema.sql`, `V2__indices_constraints_snapshot_auditoria.sql`) con índices explícitos en FKs y filtros frecuentes, restricciones `CHECK` en DDL (`cantidad >= 0`, `precio >= 0`, `monto > 0`, `saldo_pendiente >= 0`), snapshot histórico (`producto_nombre`, `producto_tono`, `marca_nombre`) en `detalle_factura` y marcas de auditoría `created_at` / `updated_at` en tablas maestras.
  3. Eliminar el problema N+1 en consultas de facturas mediante `@EntityGraph` (detalles y producto/marca/categoría) + `@BatchSize(size = 50)` en abonos (evitando `MultipleBagFetchException`), desactivar `spring.jpa.open-in-view=false`, optimizar `CategoriasIniciales` a una sola consulta dirigida y exponer endpoints paginados (`GET /producto/paginado`, `GET /factura/paginado`) con DTO `PageResponse<T>` retrocompatibles con los listados existentes.
  4. Migrar la plataforma JVM de **Java 17 a Java 21 LTS** (`pom.xml`, `Dockerfile`, `docs/constitution.md`, `AGENTS.md`, `CODEX.md`, `README.md`), añadiendo límites de memoria JVM (`-XX:MaxRAMPercentage=75.0 -XX:+UseG1GC`) en `Dockerfile`.
  5. Reducir el bundle JS inicial (`856.67 kB` → `< 500 kB`) aplicando `React.lazy()` + `<Suspense>` en vistas/modales secundarios y carga dinámica `import()` para `pdfGenerator.ts`/`jspdf`; optimizar recargas tras ajustes unitarios de stock en `App.tsx`; añadir *debounce* en búsqueda y paginación en listados UI; optimizar el uso del logo y ordenar `robots.txt`, `favicon.svg` Rosewood e `index.html` (`noindex, nofollow`, metadatos y `<noscript>`).
- **POR QUÉ:** Eliminar advertencias de bundle pesado en Vite, evitar cascadas de 7 peticiones HTTP al ajustar stock, suprimir consultas N+1 y riesgos de evolución manual con `ddl-auto=update`, modernizar el proyecto sobre Java 21 LTS y limpiar artefactos plantilla heredados de Vite.

---

## 2. Requisitos Funcionales (Sintaxis EARS)

### Migraciones Flyway, Índices, `CHECK` y Snapshot Histórico
- **RF-001 (Ubiquitous):** El archivo `pom.xml` (con aprobación explícita según Principio 10 y `AGENTS.md` #4) deberá incorporar `spring-boot-starter-flyway`, `flyway-database-postgresql` (`runtime`) y `spring-boot-starter-flyway-test` (`test`); tanto `src/main/resources/application.properties` como `src/test/resources/application*.properties` deberán habilitar Flyway (`spring.flyway.baseline-on-migrate=true`, `baseline-version=1`) y establecer `spring.jpa.hibernate.ddl-auto=validate`.
  - *Por qué:* Garantiza que tanto PostgreSQL (nuevo o brownfield existente) como H2 en pruebas validen exactamente el esquema SQL versionado antes de arrancar.

- **RF-002 (Ubiquitous):** El directorio `src/main/resources/db/migration/` deberá contener:
  - `V1__baseline_schema.sql`: definición base compatible con PostgreSQL y H2 (`MODE=PostgreSQL`) de `usuarios`, `marcas`, `categorias`, `producto`, `factura`, `detalle_factura` y `abono_factura`.
  - `V2__indices_constraints_snapshot_auditoria.sql`:
    - Índices en `producto(activo)`, `producto(cantidad)`, `producto(marca_id)`, `producto(categoria_id)`, `factura(vendedor_usuario)`, `factura(fecha, id)`, `factura(anulada)`, `factura(estado_pago)`, `detalle_factura(factura_id)`, `detalle_factura(producto_id)` y `abono_factura(factura_id, fecha, id)`.
    - Restricciones `CHECK` (`cantidad >= 0`, `precio >= 0`, `monto > 0`, `saldo_pendiente IS NULL OR saldo_pendiente >= 0`).
    - Columnas snapshot en `detalle_factura` (`producto_nombre`, `producto_tono`, `marca_nombre`) con *backfill* SQL de registros previos.
    - Columnas `created_at` y `updated_at` en `usuarios`, `marcas`, `categorias` y `producto`.
  - *Por qué:* Acelera consultas comerciales, blinda invariantes numéricas directamente en la base de datos y preserva la identidad histórica de productos vendidos.

- **RF-003 (Event-driven):** Cuando `FacturaService.crearFactura` genere un `DetalleFactura`, deberá persistir el snapshot histórico (`productoNombre`, `productoTono`, `marcaNombre`) en la línea vendida; al mapear `DetalleFacturaResponse.fromEntity()`, deberá priorizar dichos campos snapshot y usar el estado actual de `detalle.getProducto()` como fallback para compatibilidad brownfield.
  - *Por qué:* Impide que renombrar o cambiar el tono/marca de un producto altere retroactivamente facturas ya emitidas (Principio 12).

- **RF-004 (Event-driven):** Al crear o actualizar entidades maestras (`Usuario`, `Marca`, `Categoria`, `Producto`), los callbacks `@PrePersist` y `@PreUpdate` deberán poblar automáticamente `createdAt` y `updatedAt` sin requerir entrada manual desde controladores.
  - *Por qué:* Provee trazabilidad temporal de catálogo y cuentas.

---

### Rendimiento Backend (`@EntityGraph`, Paginación, `open-in-view` y Arranque)
- **RF-005 (Ubiquitous):** El sistema deberá configurar `spring.jpa.open-in-view=false`, eliminar la consulta N+1 de `FacturaRepository` mediante `@EntityGraph(attributePaths = {"detalles", "detalles.producto", "detalles.producto.marca", "detalles.producto.categoria"})` en consultas de facturas y `@BatchSize(size = 50)` en `Factura.abonos`, y unificar el *backfill* inicial de `CategoriasIniciales.java` en una única consulta dirigida (`findProductosConDatosPendientes()`).
  - *Por qué:* Reduce drásticamente el número de round-trips SQL al listar facturas y acelera el arranque sin mantener sesiones Hibernate abiertas durante la serialización JSON.

- **RF-006 (Event-driven):** El backend deberá exponer `PageResponse<T>` (DTO genérico validado sin exponer `PageImpl` crudo) y los endpoints paginados `GET /producto/paginado` (`page`, `size`, `incluirInactivos` restringido a `ADMIN`) y `GET /factura/paginado` (`page`, `size` con segregación RBAC `ADMIN`/`VENDEDOR`), manteniendo intactos los endpoints `GET /producto/obtener-productos` y `GET /factura/obtener-facturas`.
  - *Por qué:* Permite escalar catálogos e historiales grandes paginando desde base de datos sin romper integraciones ni pruebas existentes.

---

### Migración Oficial a Java 21 LTS y Contenedor JVM
- **RF-007 (Ubiquitous):** El proyecto deberá actualizar su versión objetivo de Java 17 a **Java 21 LTS** en `pom.xml` (`<java.version>21</java.version>`), `Dockerfile` (`maven:3.9.6-eclipse-temurin-21` y `eclipse-temurin:21-jre-jammy`, añadiendo `-XX:MaxRAMPercentage=75.0 -XX:+UseG1GC` en `ENTRYPOINT`), `docs/constitution.md` (Principio 1), `AGENTS.md`, `CODEX.md` y `README.md`.
  - *Por qué:* Adopta Java 21 LTS ya instalado en el entorno y optimiza la gestión de heap en contenedores con memoria limitada (p. ej. 512 MB en Render).

---

### Rendimiento Frontend, Paginación/Debounce UI y SEO
- **RF-008 (Ubiquitous):** El punto de entrada `frontend/src/App.tsx` deberá cargar de forma diferida (`React.lazy()` + `<Suspense>`) las vistas secundarias (`InvoiceHistoryView`, `MonthlySalesView`, `BrandManagementView`, `CategoryManagementView`) y los modales (`ProductModal`, `QuickSaleModal`, `InvoiceDetailModal`, `BrandManagementModal`, `CategoryManagementModal`); asimismo, `InvoiceHistoryView.tsx`, `MonthlySalesView.tsx` e `InvoiceDetailModal.tsx` deberán cargar `pdfGenerator.ts` mediante `import()` dinámico únicamente cuando la usuaria solicite descargar un PDF, logrando que el chunk JS principal generado por `vite build` sea estrictamente menor a `500 kB`.
  - *Por qué:* Elimina la advertencia oficial de Vite (> 500 kB) y evita descargar ~380 kB de `jspdf`/`html2canvas`/`dompurify` en el arranque inicial.

- **RF-009 (Event-driven):** Cuando en `App.tsx` se ejecuten operaciones puntuales de inventario (`handleQuickAdjustStock`, `handleRestock`, `handleSaveProduct`, `handleDeleteProduct`, `handleReactivateProduct`), la aplicación deberá refrescar selectivamente únicamente `products`, `lowStockProducts` y `totalInventory` (solo si es `ADMIN`), evitando re-consultar `checkBackendHealth()`, `brands`, `categories` e `invoices`; de forma análoga, `handleQuickSale` refrescará `products`, `lowStockProducts`, `totalInventory` (si `ADMIN`) e `invoices`.
  - *Por qué:* Elimina la cascada de 7 peticiones HTTP en ajustes rápidos `+1`/`-1` mejorando la latencia percibida.

- **RF-010 (State-driven):** Mientras la usuaria interactúe con búsquedas o tablas extensas en `App.tsx` / `ProductTable` / `ProductGrid`, `InvoiceHistoryView.tsx` y `MonthlySalesView.tsx`, la UI deberá aplicar *debounce* en búsqueda textual (`useDebouncedValue`, ~`220ms`) y controles de paginación local accesible (p. ej. `24` productos o `20` facturas por página con reinicio automático a página 1 al cambiar filtros).
  - *Por qué:* Mantiene fluida la interfaz en móviles y catálogos crecientes.

- **RF-011 (Ubiquitous):** En `frontend/public/` y `frontend/index.html`:
  - Eliminar los iconos plantilla sin uso de Vite (`frontend/public/icons.svg`) y reemplazar `frontend/public/favicon.svg` por un icono SVG editorial Rosewood de Dunamis Makeup.
  - Añadir `width`, `height` y `decoding="async"` en las renderizaciones de `/logo-dunamis.webp` (`LoginScreen.tsx`, `Sidebar.tsx`, `MobileHeader.tsx`) y optimizar peso/dimensiones de `logo-dunamis.webp` si corresponde.
  - Crear `frontend/public/robots.txt` (`User-agent: *` / `Disallow: /`).
  - Actualizar `frontend/index.html` con `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />`, `<meta name="robots" content="noindex, nofollow" />`, `<meta name="description" ... />`, `<meta name="theme-color" content="#944960" />`, metadatos Open Graph (`og:title`, `og:description`, `og:type`, `og:image`) y bloque `<noscript>` informativo en español.
  - *Por qué:* Protege rutas privadas de indexación indeseada, corrige activos huérfanos y profesionaliza previsualizaciones al compartir enlaces.

---

## 3. Fuera de Alcance y Decisiones Técnicas
1. **Campos monetarios en `Double` (`DOUBLE PRECISION`) vs `BigDecimal`:** El catálogo y facturación operan en Pesos Colombianos (`COP`) sin centavos, por lo que mantener `Double` (`DOUBLE PRECISION` en SQL) con restricciones `CHECK` en Flyway evita romper 221 pruebas y contratos existentes sin pérdida de precisión en enteros COP; una migración a `BigDecimal` queda diferida únicamente para una eventual expansión multi-moneda con decimales.
2. **Almacenamiento distribuido o caché Redis:** No se introducen cachés externas en Spec 013.

---

## 4. Casos Límite y Compatibilidad (Brownfield)
1. **Bases PostgreSQL ya existentes en producción:** Con `spring.flyway.baseline-on-migrate=true` y `baseline-version=1`, Flyway no re-ejecutará `V1` sobre tablas ya creadas y aplicará limpiamente `V2` (índices `IF NOT EXISTS`, columnas `ADD COLUMN IF NOT EXISTS`, backfill de snapshots y `CHECK`).
2. **Compatibilidad SQL entre PostgreSQL y H2 (`MODE=PostgreSQL`):** `V1` y `V2` evitarán sintaxis exclusiva de PostgreSQL como bloques `DO $$ ... END $$;`, validando en cada ejecución de `.\mvnw.cmd test` contra H2 con `ddl-auto=validate`.
3. **Chunking y pruebas frontend en Node:** `inventoryStatusBar`, `loginScreen`, `uiAccessibility`, `api.test.ts` y `demoStore.test.ts` deben seguir ejecutándose sin errores con `node --test --experimental-strip-types`. En `App.tsx`, los `Suspense` fallbacks deben mantener experiencia visual limpia sin parpadeos bruscos.

---

## 5. Criterios de Finalización (Definition of Done)
1. **Backend & Base de Datos:**
   - Java 21 LTS compilando limpio con `.\mvnw.cmd test` y **100%** de pruebas en verde (existentes + nuevas pruebas para `DetalleFactura` snapshot histórico, `@EntityGraph` sin N+1, endpoints `/paginado`, `PageResponse` y validación de Flyway + `ddl-auto=validate` en H2).
   - `spring.jpa.open-in-view=false` activo sin `LazyInitializationException` en ningún endpoint.
2. **Frontend & SEO:**
   - `npm --prefix frontend run build` genera el chunk principal (`dist/assets/index-*.js`) estrictamente **< 500 kB** sin advertencia de tamaño de chunk de Vite.
   - `npm --prefix frontend run lint` con **0 errores y 0 advertencias**.
   - `npm --prefix frontend test` con **100%** de suites pasando (incluyendo pruebas para `useDebouncedValue` y `PaginationControls` / paginación).
   - `robots.txt`, `favicon.svg` Rosewood y metadatos SEO presentes en `frontend/index.html`; `icons.svg` eliminado.
3. **Gate Full:**
   - `powershell -ExecutionPolicy Bypass -File .agents/harness/scripts/verify_gate.ps1 -Gate full` en estado **APROBADO**.
