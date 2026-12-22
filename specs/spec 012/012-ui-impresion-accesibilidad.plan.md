# Plan de Implementación 012: Sistema Visual `theme.css`, Impresión y Accesibilidad WCAG AA

Este plan organiza el trabajo exclusivamente en capa **Frontend** en ondas paralelas con propiedad disjunta de archivos antes del cierre **QA**.

---

## Fase 1 (Onda 1 - Paralela por Módulos): CSS, Utilidades Compartidas, API y Eliminación de Código Muerto

### Sub-bloque 1A — Sistema Visual `theme.css` (`Worker CSS`)
**Archivo propiedad exclusiva:**
- `frontend/src/styles/theme.css`

**Acciones Técnicas:**
1. Ajustar tokens WCAG AA:
   - `--color-text-subtle: #755865;` (`>= 5.5:1` sobre `#FFFFFF`, `--color-canvas` y `--color-rose-subtle`).
   - `--color-accent-gold: #8E5727;` (`>= 5.35:1` sobre `#FFFFFF` y `--color-accent-gold-light`).
2. Añadir tokens faltantes:
   - `--color-parchment: #F6ECEF;`
   - `--color-surface-subtle: #F9F2F5;`
   - `--color-success: var(--color-sage);`
   - `--color-success-light: var(--color-sage-light);`
   - `--color-success-border: var(--color-sage-border);`
3. Definir clases ausentes: `.badge-generic`, `.badge-status`, `.badge-inactive`, `.btn-outline`, `.alert`, `.alert-error`, `.sr-only`, `.hide-on-xs` (mostrada desde `min-width: 640px`).
4. Ampliar `.stock-stepper-btn` a `2.125rem × 2.125rem` (`34px`) en escritorio y `2.75rem × 2.75rem` (`44px`) bajo `@media (pointer: coarse)`.
5. Añadir reglas `@media print` ocultando `.sidebar`, `.desktop-topbar`, `.mobile-header`, `.demo-notice-banner`, `.no-print`, botones/acciones de backdrop y desplegando `.modal-backdrop` -> `.invoice-printable-container` -> `.printable-receipt` con ancho completo y sin sombras ni cortes.
6. Añadir `@media (prefers-reduced-motion: reduce)` desactivando animaciones y transiciones prolongadas.

### Sub-bloque 1B — Utilidades, Hooks Accesibles, `ConfirmDialog` y Refactor `api.ts` (`Worker Core Frontend`)
**Archivos propiedad exclusiva:**
- `frontend/src/utils/formatters.ts` *(nuevo)*
- `frontend/src/hooks/useAccessibleModal.ts` *(nuevo)*
- `frontend/src/components/CategoryBadge.tsx` *(nuevo)*
- `frontend/src/components/ConfirmDialog.tsx` *(nuevo)*
- `frontend/src/services/pdfGenerator.ts` *(re-exportar `formatCOP` desde `../utils/formatters`)*
- `frontend/src/services/api.ts`
- `frontend/src/components/Header.tsx` *(eliminar)*

**Acciones Técnicas:**
1. Crear `formatters.ts` con `formatCOP(val: number)` y `getCategoryBadgeMeta(cat)` (`label`, `className`).
2. Crear `CategoryBadge.tsx` reutilizable consumiendo `getCategoryBadgeMeta` (para reemplazar copias en `ProductGrid`, `ProductTable`, `LowStockDrawer`).
3. Crear `useAccessibleModal.ts`: hook que recibe `{ isOpen, onClose, disabled?, containerRef }` gestionando `Escape`, *focus trap* (`Tab`/`Shift+Tab` dentro de `containerRef`), foco inicial y restauración de `document.activeElement` al cerrar (seguro en SSR sin `document`).
4. Crear `ConfirmDialog.tsx`: diálogo Rosewood accesible (usando `useAccessibleModal`, `role="alertdialog"`/`"dialog"`, `aria-modal="true"`, `zIndex: 1200` para soportar apertura desde modales) con variantes `danger` / `warning` / `primary`.
5. Refactorizar `api.ts` extrayendo helpers privados (`buildHeaders`, `parseErrorMessage`, `requestJson`, `fetchResource`) sin alterar las firmas públicas ni los errores/códigos validados por `api.test.ts`.
6. Eliminar `frontend/src/components/Header.tsx`.

---

## Fase 2 (Onda 2 - Paralela por Grupos de Componentes): Modales, Vistas y Pruebas

*(Depende de Fase 1 para usar `useAccessibleModal`, `ConfirmDialog`, `CategoryBadge`, `formatCOP` y clases de `theme.css`)*

### Sub-bloque 2A — Modales y Drawer (`Worker Modals`)
**Archivos propiedad exclusiva:**
- `frontend/src/components/ProductModal.tsx`
- `frontend/src/components/QuickSaleModal.tsx`
- `frontend/src/components/InvoiceDetailModal.tsx`
- `frontend/src/components/BrandManagementModal.tsx`
- `frontend/src/components/CategoryManagementModal.tsx`
- `frontend/src/components/StateViews.tsx`
- `frontend/src/components/LowStockDrawer.tsx`

**Acciones Técnicas:**
1. Integrar `useAccessibleModal` en los 6 modales (`ProductModal`, `QuickSaleModal`, `InvoiceDetailModal`, `BrandManagementModal`, `CategoryManagementModal`, `DeleteConfirmModal` en `StateViews.tsx`) y en `LowStockDrawer`.
2. Añadir `aria-label="Cerrar..."` a todos los botones `<X />`, `<Trash2 />` e icon-buttons sin texto; vincular `<label htmlFor>` / `aria-label` en inputs/selects de `QuickSaleModal` (selector de producto y cantidad por fila), `InvoiceDetailModal` (abonoInput, medioPago, notas) y `LowStockDrawer` (stock personalizado).
3. Reemplazar `window.confirm()` por `<ConfirmDialog />` en `BrandManagementModal` y `CategoryManagementModal`.
4. Eliminar texto de endpoints (`GET /marcas`, `GET /categorias`, `GET /producto/acabarse`, `POST /marcas...`, `POST /categorias...`) de textos visibles y atributos `title`.
5. Actualizar copy de `DeleteConfirmModal` en `StateViews.tsx` distinguiendo desactivación lógica (con facturas) vs eliminación definitiva (sin facturas).
6. Consumir `formatCOP` desde `../utils/formatters` en `ProductModal`, `QuickSaleModal`, `InvoiceDetailModal` y `<CategoryBadge />` en `LowStockDrawer`.

### Sub-bloque 2B — Vistas, Navegación y Pruebas Unitarias (`Worker Views & Tests`)
**Archivos propiedad exclusiva:**
- `frontend/src/components/Sidebar.tsx`
- `frontend/src/components/DesktopTopBar.tsx`
- `frontend/src/components/MonthlySalesView.tsx`
- `frontend/src/components/InvoiceHistoryView.tsx`
- `frontend/src/components/ProductToolbar.tsx`
- `frontend/src/components/ProductTable.tsx`
- `frontend/src/components/ProductGrid.tsx`
- `frontend/src/components/InventoryStatusBar.tsx`
- `frontend/src/components/BrandManagementView.tsx`
- `frontend/src/components/CategoryManagementView.tsx`
- `frontend/src/utils/__tests__/formatters.test.ts` *(nuevo)*
- `frontend/src/components/__tests__/uiAccessibility.test.ts` *(nuevo)*
- `frontend/package.json` *(solo agregar nuevas suites al script `"test"`, sin añadir dependencias)*

**Acciones Técnicas:**
1. Jerarquía de encabezados: cambiar `<h1>` en `Sidebar.tsx` a `<span className="sidebar-brand-title">` y promover el título activo en `DesktopTopBar.tsx` a `<h1 className="desktop-topbar-title">`.
2. En `MonthlySalesView.tsx`: cambiar `.input-field`/`.input-select` -> `.form-input`/`.form-select`; añadir `aria-label` a selector de mes, campo de búsqueda, botón limpiar búsqueda `<X />`, selector de estado de pago y botones de detalle/PDF.
3. En `InvoiceHistoryView.tsx`: añadir `aria-label` al campo de fecha (`<input type="date">`), botón limpiar fecha/búsqueda y botones de detalle/PDF.
4. En `ProductToolbar.tsx` y `BrandManagementView.tsx`: reemplazar `hidden sm:inline` -> `hide-on-xs` y añadir `aria-label` al botón limpiar búsqueda `<X />`.
5. En `ProductTable.tsx` y `ProductGrid.tsx`: reemplazar copias locales de `formatCOP` y `getCategoryBadge` por imports de `formatters.ts` y `<CategoryBadge />`; eliminar `(GET /producto/acabarse)` de `title`; añadir `aria-label` descriptivos a `<Edit2 />`, `<Trash2 />`, `<Minus />` y `<Plus />`.
6. En `InventoryStatusBar.tsx`: importar `formatCOP` de `../utils/formatters`.
7. En `BrandManagementView.tsx` y `CategoryManagementView.tsx`: reemplazar `window.confirm()` por `<ConfirmDialog />`.
8. Crear pruebas unitarias en `formatters.test.ts` (`formatCOP`, `getCategoryBadgeMeta` para zonas cosméticas y dinámicas/nulas) y `uiAccessibility.test.ts` (`CategoryBadge`, `ConfirmDialog`, `DeleteConfirmModal` copy honesto, presencia de `aria-label` y ausencia de rutas de API en `LowStockDrawer` / `InventoryStatusBar` con `renderToStaticMarkup`), registrándolas en `frontend/package.json`.

---

## Fase 3 (Onda 3 - QA & Review): Verificación Completa y Auditoría WCAG/CSS
1. Verificar con script rápido que todas las clases y custom properties CSS usadas en `frontend/src/components/**` estén definidas en `theme.css` y que `window.confirm(` / rutas `GET /` no aparezcan en textos UI.
2. Ejecutar `powershell -ExecutionPolicy Bypass -File .agents/harness/scripts/verify_gate.ps1 -Gate full` y confirmar estado `APROBADO`.
3. Revisar `git diff` contra `docs/constitution.md` y criterios de aceptación de la Spec 012.
