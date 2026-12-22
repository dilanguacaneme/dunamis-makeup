# Tareas de Implementación 012: Sistema Visual `theme.css`, Impresión y Accesibilidad WCAG AA

## Onda 1 — Sistema Visual y Core Frontend
- [ ] Actualizar `frontend/src/styles/theme.css`: ajustar contraste WCAG AA en `--color-text-subtle` y `--color-accent-gold`, definir tokens (`--color-parchment`, `--color-surface-subtle`, `--color-success*`) y clases (`.badge-generic`, `.badge-status`, `.badge-inactive`, `.btn-outline`, `.alert`, `.alert-error`, `.sr-only`, `.hide-on-xs`), ampliar área táctil `.stock-stepper-btn`, y agregar `@media print` + `@media (prefers-reduced-motion: reduce)`
- [ ] Crear `frontend/src/utils/formatters.ts` (`formatCOP`, `getCategoryBadgeMeta`) y `frontend/src/components/CategoryBadge.tsx`, manteniendo re-export `formatCOP` en `pdfGenerator.ts`
- [ ] Crear `frontend/src/hooks/useAccessibleModal.ts` (`Escape`, *focus trap* y retorno de foco) y `frontend/src/components/ConfirmDialog.tsx`
- [ ] Refactorizar `frontend/src/services/api.ts` extrayendo helpers internos reutilizables de fetch/headers/errores sin alterar contratos públicos ni `api.test.ts`
- [ ] Eliminar componente muerto `frontend/src/components/Header.tsx`

## Onda 2 — Modales, Vistas y Pruebas Unitarias
- [ ] Integrar `useAccessibleModal`, `aria-label` en botones de solo icono y `<label htmlFor>` / `aria-label` en campos de `ProductModal.tsx`, `QuickSaleModal.tsx`, `InvoiceDetailModal.tsx`, `BrandManagementModal.tsx`, `CategoryManagementModal.tsx`, `StateViews.tsx` y `LowStockDrawer.tsx`
- [ ] Reemplazar `window.confirm()` por `<ConfirmDialog />` en `BrandManagementModal.tsx`, `BrandManagementView.tsx`, `CategoryManagementModal.tsx` y `CategoryManagementView.tsx`
- [ ] Eliminar rutas de API visibles al usuario en `ProductModal.tsx`, `LowStockDrawer.tsx`, `BrandManagementModal.tsx`, `CategoryManagementModal.tsx`, `ProductGrid.tsx` y `ProductTable.tsx`, y precisar copy de borrado lógico vs físico en `DeleteConfirmModal` (`StateViews.tsx`)
- [ ] Corregir jerarquía `<h1>` (`Sidebar.tsx` -> `<span className="sidebar-brand-title">`, `DesktopTopBar.tsx` -> `<h1>`)
- [ ] Corregir `.input-field`/`.input-select` en `MonthlySalesView.tsx`, `hidden sm:inline` -> `hide-on-xs` en `ProductToolbar.tsx` / `BrandManagementView.tsx`, añadir `aria-label` en controles sin etiqueta y botones de acción de `MonthlySalesView.tsx`, `InvoiceHistoryView.tsx`, `ProductTable.tsx`, `ProductGrid.tsx` y `ProductToolbar.tsx`, y reemplazar copias de `formatCOP` / `getCategoryBadge`
- [ ] Crear `frontend/src/utils/__tests__/formatters.test.ts` y `frontend/src/components/__tests__/uiAccessibility.test.ts` y registrarlas en `"test"` de `frontend/package.json` (sin nuevas dependencias)

## Onda 3 — QA y Review (`Worker QA`)
- [ ] Verificar ausencia de clases/tokens CSS indefinidos, ausencia de `window.confirm()` y ausencia de rutas API en la UI
- [ ] Ejecutar `npm --prefix frontend run lint`, `npm --prefix frontend run build` y `npm --prefix frontend test` verificando 0 errores y 0 advertencias
- [ ] Ejecutar `powershell -ExecutionPolicy Bypass -File .agents/harness/scripts/verify_gate.ps1 -Gate full` y verificar estado `APROBADO`
