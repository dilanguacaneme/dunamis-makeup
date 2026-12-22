# Roadmap de Specs de Remediación (Auditoría Integral)

Este documento centraliza la planificación SDD derivada de [auditoria-integral-dunamis-makeup.md](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/docs/auditoria-integral-dunamis-makeup.md), agrupada en **4 especificaciones compatibles (`spec 010` a `spec 013`)** listas para ejecutarse con el flujo `spec → plan → tasks` y el harness multi-agente (`.agents/harness/`).

---

## Orden de Ejecución Sugerido

```text
[spec 010: Estabilización Funcional, Contratos POS y Cobertura Frontend]   (P0 - Inmediato)
       │
       ▼
[spec 011: Endurecimiento de Seguridad, Sesiones y Concurrencia]            (P1 - Corto plazo)
       │
       ▼
[spec 012: Sistema Visual theme.css, Impresión y Accesibilidad WCAG AA]     (P1 - Corto plazo)
       │
       ▼
[spec 013: Rendimiento, Evolución de Base de Datos y SEO]                   (P2 - Mediano plazo)
```

---

## `spec 010` — Estabilización Funcional, Contratos POS y Cobertura Frontend
**Prioridad:** P0 (Inmediato)  
**Objetivo:** Dejar el 100% de las pruebas en verde, corregir defectos funcionales visibles y alinear el comportamiento entre Backend, Frontend y `demoStore`.

### Alcance Detallado
1. **Pruebas y paridad `demoStore`:**
   - Corregir el test roto en `frontend/src/services/__tests__/demoStore.test.ts:307` (`inv.detalles![0].productoId ?? inv.detalles![0].producto?.id`).
   - Consolidar cantidades de productos repetidos en `demoStore.createInvoice` (`frontend/src/services/demoData.ts`) antes de descontar stock, impidiendo existencias negativas (Constitución Principio 4).
   - Añadir suite automatizada en frontend para `frontend/src/services/api.ts` y componentes críticos (`LoginScreen.tsx`, `QuickSaleModal.tsx`), cumpliendo el DoD de Spec 001 y Principio 9 de `docs/constitution.md`.
2. **Facturación, PDF y Reportes:**
   - Corregir filtro por fecha en `frontend/src/components/InvoiceHistoryView.tsx:58-60` (usar coincidencia por prefijo `startsWith(dateFilter)` o comparación `YYYY-MM-DD` frente a timestamps ISO).
   - Excluir facturas con `anulada === true` de los totales (`facturado`, `recaudado`, `saldo`, `ticketPromedio`) y conteos en `frontend/src/components/MonthlySalesView.tsx`, añadiendo además badge visual para facturas anuladas si se consultan.
   - Exponer `productoTono` y `marcaNombre` en `DetalleFacturaResponse.java` y en `demoData.ts` (`INITIAL_DEMO_INVOICES` y `createInvoice`), para que `InvoiceDetailModal.tsx` y `pdfGenerator.ts` muestren el tono y la marca en las líneas de factura (cierre completo de Spec 009 RF-015).
3. **POS y Ciclo de Sesión:**
   - Habilitar selector de `medioPagoInicial` (`EFECTIVO`, `TRANSFERENCIA`, `NEQUI`, `DAVIPLATA`, `TARJETA`, `OTRO`) y notas opcionales en `QuickSaleModal.tsx`.
   - Corregir vista previa de `abonoParcialMonto` en `QuickSaleModal.tsx` cuando el usuario borra el campo numérico.
   - Reiniciar `categories`, `activeTab` (`'inventory'`) y `showInactiveProducts` (`false`) en `handleLogout` (`App.tsx`).
   - Eliminar el fallback silencioso de `getCategories()` hacia `demoStore` cuando falla la petición al backend real en modo conectado (`App.tsx:148-151`).

### Distribución DAG (Workers)
- **Onda 1 (Paralela):**
  - `Worker Backend`: `DetalleFacturaResponse.java`, `FacturaServiceTest.java`, `FacturaIntegrationTest.java`.
  - `Worker Frontend`: `demoStore.test.ts`, `demoData.ts`, `InvoiceHistoryView.tsx`, `MonthlySalesView.tsx`, `QuickSaleModal.tsx`, `InvoiceDetailModal.tsx`, `pdfGenerator.ts`, `App.tsx`, tests de `api.ts` / `LoginScreen.tsx`.
- **Onda 2 (Secuencial):**
  - `Worker QA`: verificación cruzada Demo ↔ Backend y `verify_gate.ps1 -Gate full`.

---

## `spec 011` — Endurecimiento de Seguridad, Sesiones y Concurrencia
**Prioridad:** P1 (Corto plazo)  
**Objetivo:** Blindar el ciclo de sesión/cookies, activar seguridad a nivel de método, eliminar condiciones de carrera en stock/abonos y endurecer el contenedor Docker.

### Alcance Detallado
1. **Sesión, Cookies y Proxy (`AuthController.java`, `application.properties`):**
   - Eliminar la creación manual redundante de `Cookie("JSESSIONID", ...)` en `AuthController.login` (permitiendo que Spring/Tomcat gestione `HttpOnly`, `SameSite=Lax` y `Secure`).
   - Limpiar explícitamente la cookie `XSRF-TOKEN` (`MaxAge=0`) en `AuthController.logout` (Spec 001 RF-010).
   - Configurar `server.servlet.session.timeout=120m` (Spec 001 RF-008/RF-009) y `server.forward-headers-strategy=framework` para respetar HTTPS tras el proxy de Render/Vercel.
2. **RBAC y Concurrencia Transaccional:**
   - Añadir `@EnableMethodSecurity` en `SecurityConfig.java` para que `@PreAuthorize("hasRole('ADMIN')")` en `FacturaController.anularFactura` sea efectivo.
   - Revisar política de acceso de `GET /producto/total-inventario` (`ADMIN` vs `VENDEDOR`) y alinear `SecurityConfig` con `README.md`.
   - Implementar bloqueo pesimista (`@Lock(LockModeType.PESSIMISTIC_WRITE)`) o bloqueo optimista (`@Version`) en `Producto` y `Factura` durante `crearFactura`, `registrarAbono` y ajustes rápidos de stock, evitando *race conditions* de stock negativo o sobrepago.
3. **Protección Perimetral, Infraestructura y Gobernanza:**
   - Implementar *rate limiting* en `POST /api/auth/login` frente a fuerza bruta.
   - Configurar cabeceras HTTP de seguridad (`Content-Security-Policy`, `Permissions-Policy`) en `SecurityConfig.java` y/o `frontend/vercel.json`.
   - Endurecer `Dockerfile`: ejecutar con usuario no-root (`USER`), añadir `HEALTHCHECK` y retirar `-DskipTests` (o ejecutar suite en CI antes del build).
   - Alinear documentación de rutas, contratos y rama activa (`developer` vs `intregacion-sdd`) en `AGENTS.md` y `README.md`.

### Distribución DAG (Workers)
- **Onda 1 (Paralela):**
  - `Worker Backend`: `SecurityConfig.java`, `AuthController.java`, entidades/repositorios (`@Lock`/`@Version`), `application.properties`, `Dockerfile`.
  - `Worker Frontend`: cabeceras en `frontend/vercel.json` (si aplica) y documentación (`README.md`, `AGENTS.md`).
- **Onda 2 (Secuencial):**
  - `Worker QA`: pruebas de integración de concurrencia, CSRF/cookies, RBAC y `verify_gate.ps1 -Gate full`.

---

## `spec 012` — Sistema Visual `theme.css`, Impresión y Accesibilidad WCAG AA
**Prioridad:** P1 (Corto plazo)  
**Objetivo:** Corregir clases/variables CSS faltantes, habilitar impresión de facturas, limpiar código muerto y cumplir WCAG 2.1/2.2 AA.

### Alcance Detallado
1. **Completitud del Sistema Visual (`frontend/src/styles/theme.css`):**
   - Definir las clases ausentes usadas por componentes: `.badge-generic`, `.badge-status`, `.badge-inactive`, `.btn-outline`, `.alert`, `.alert-error`, `.sr-only`.
   - Definir las custom properties ausentes: `--color-parchment`, `--color-surface-subtle`, `--color-success`.
   - Reemplazar `.input-field` / `.input-select` por `.form-input` / `.form-select` en `MonthlySalesView.tsx` y eliminar clases Tailwind inoperantes (`hidden sm:inline`) implementando utilidades equivalentes o diseño responsive propio en CSS.
   - Implementar reglas `@media print` para `.no-print`, `.invoice-printable-container` y `.printable-receipt` en `InvoiceDetailModal.tsx`.
2. **Accesibilidad (WCAG 2.1 / 2.2 AA):**
   - Ajustar `--color-text-subtle` y `--color-accent-gold` para alcanzar contraste mínimo `>= 4.5:1` sobre `#FFFFFF`, `--color-canvas` y fondos de badges.
   - Añadir cierre con tecla `Escape`, *focus trap* y retorno de foco al disparador en los 6 modales (`ProductModal`, `QuickSaleModal`, `InvoiceDetailModal`, `BrandManagementModal`, `CategoryManagementModal`, `DeleteConfirmModal`) y `LowStockDrawer`.
   - Añadir `aria-label` a todos los botones de solo icono (`X`, `Edit2`, `Trash2`, `Minus`, `Plus`, limpiar filtros).
   - Vincular `<label htmlFor>` o `aria-label` en inputs de `QuickSaleModal`, `InvoiceHistoryView`, `MonthlySalesView`, `InvoiceDetailModal` y `LowStockDrawer`.
   - Corregir jerarquía de encabezados (`<h1>` principal en la vista activa en lugar del logo del `<aside>`), ampliar área táctil de `.stock-stepper-btn` y añadir `@media (prefers-reduced-motion: reduce)`.
3. **UX y Deuda Técnica UI:**
   - Reemplazar `window.confirm()` nativo en `BrandManagement*` y `CategoryManagement*` por un modal de confirmación consistente con el diseño Rosewood.
   - Eliminar rutas de API de textos visibles al usuario (`GET /marcas`, `GET /categorias`, `GET /producto/acabarse`, etc.).
   - Corregir el texto de `DeleteConfirmModal` para distinguir desactivación lógica vs eliminación definitiva.
   - Eliminar `frontend/src/components/Header.tsx` (código muerto) y unificar duplicación en `*Modal`/`*View` de Marcas y Categorías, `formatCOP`, `getCategoryBadge` y cliente HTTP `api.ts`.

### Distribución DAG (Workers)
- **Onda 1:**
  - `Worker Frontend`: `theme.css`, componentes React, `api.ts` y limpieza de `Header.tsx`.
- **Onda 2:**
  - `Worker QA`: verificación de contraste, navegación por teclado, impresión, `oxlint`, `vite build` y tests frontend.

---

## `spec 013` — Rendimiento, Evolución de Base de Datos y SEO
**Prioridad:** P2 (Mediano plazo)  
**Objetivo:** Versionar la base de datos de manera segura, eliminar consultas N+1, reducir el bundle JS inicial (`844.50 kB`) y ordenar metadatos/SEO.

> **Nota de Gobernanza (`AGENTS.md` #4):** La incorporación de **Flyway** en `pom.xml` y una eventual actualización a **Java 21 LTS** (`pom.xml`, `Dockerfile`, `docs/constitution.md`) requieren aprobación explícita previa al aprobar esta spec.

### Alcance Detallado
1. **Base de Datos y Rendimiento Backend:**
   - Incorporar **Flyway** (`classpath:db/migration`) y pasar `spring.jpa.hibernate.ddl-auto` de `update` a `validate` en producción.
   - Crear índices explícitos sobre FKs y columnas de consulta frecuente (`producto`, `factura`, `detalle_factura`, `abono_factura`).
   - Evaluar migración brownfield de campos monetarios (`Double` → `BigDecimal` / `NUMERIC(12,2)`), restricciones `CHECK` en DDL (`cantidad >= 0`, `precio >= 0`, `monto > 0`), snapshot histórico de nombre/tono en `detalle_factura` y timestamps `created_at` / `updated_at`.
   - Eliminar problema N+1 en `FacturaRepository` mediante `@EntityGraph` / `JOIN FETCH`, añadir paginación (`Pageable`) en listados, fijar `spring.jpa.open-in-view=false`, optimizar `CategoriasIniciales` (evitar doble `findAll()`) y añadir límites JVM (`-XX:MaxRAMPercentage=75.0`) en `Dockerfile`.
   - *(Opcional en esta spec)*: Migración oficial de **Java 17 → Java 21 LTS** (`pom.xml`, `Dockerfile`, `constitution.md`, `AGENTS.md`, `CODEX.md`, `README.md`).
2. **Rendimiento Frontend y SEO:**
   - Aplicar `React.lazy()` + `Suspense` a vistas/modales secundarios y carga dinámica `import()` para `pdfGenerator.ts`/`jspdf`, bajando el chunk principal por debajo de `500 kB`.
   - Evitar recargar los 6 endpoints completos + health check tras micro-operaciones (`+1`/`-1` en stock stepper) en `App.tsx`.
   - Optimizar `frontend/public/logo-dunamis.webp` (~130 KB) y añadir paginación/debounce en tablas y búsqueda.
   - Definir estrategia de indexación en `frontend/public/robots.txt` y `frontend/index.html` (`noindex, nofollow` si es back-office privado), enlazar `favicon.svg` (o eliminar activos huérfanos `favicon.svg`/`icons.svg`), añadir `<meta name="description">`, `theme-color`, Open Graph básicos y `<noscript>`.

### Distribución DAG (Workers)
- **Onda 1 (Paralela):**
  - `Worker Backend`: migraciones Flyway, índices, `@EntityGraph`, paginación, `application.properties`, `Dockerfile`.
  - `Worker Frontend`: code-splitting (`React.lazy` + `jspdf` dinámico), optimización de `loadData` y assets, `index.html` / `robots.txt`.
- **Onda 2 (Secuencial):**
  - `Worker QA`: pruebas de migración brownfield en H2/PostgreSQL, medición de tamaño de bundle (`vite build`) y `verify_gate.ps1 -Gate full`.
