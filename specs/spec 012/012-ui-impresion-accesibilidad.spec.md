# Especificación 012: Sistema Visual `theme.css`, Impresión y Accesibilidad WCAG AA

## 1. Propósito y Contexto
- **QUÉ:** Completar el sistema de diseño Rosewood en `frontend/src/styles/theme.css`, habilitar la impresión limpia de comprobantes, alcanzar conformidad WCAG 2.1/2.2 AA en contraste, teclado y semántica, mejorar la experiencia móvil/UX y eliminar código muerto y duplicación técnica en el frontend ([auditoria-integral-dunamis-makeup.md](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/docs/auditoria-integral-dunamis-makeup.md), [roadmap-specs-auditoria.md](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/docs/roadmap-specs-auditoria.md)):
  1. Definir todas las clases CSS y custom properties ausentes en `theme.css` usadas por los componentes (`.badge-generic`, `.badge-status`, `.badge-inactive`, `.btn-outline`, `.alert`, `.alert-error`, `.sr-only`, `--color-parchment`, `--color-surface-subtle`, `--color-success`), corregir `MonthlySalesView.tsx` (`.form-input`/`.form-select`) y reemplazar utilidades Tailwind inoperantes (`hidden sm:inline`).
  2. Implementar reglas `@media print` para imprimir limpiamente `.printable-receipt` desde `InvoiceDetailModal.tsx` ocultando overlays, barras de navegación y controles `.no-print`.
  3. Cumplir WCAG 2.1/2.2 AA en contraste (`--color-text-subtle` y `--color-accent-gold` >= `4.5:1`), gestión de foco (`Escape`, *focus trap* y retorno de foco al disparador) en los 6 modales y `LowStockDrawer`, nombres accesibles (`aria-label` / `<label htmlFor>`), jerarquía de encabezados (`<h1>` en la vista principal en lugar del `<aside>`), áreas táctiles mejoradas para `.stock-stepper-btn` y `@media (prefers-reduced-motion: reduce)`.
  4. Reemplazar `window.confirm()` en gestión de Marcas y Categorías por un diálogo modal Rosewood accesible, eliminar jerga técnica de endpoints REST visibles al usuario, precisar el texto de `DeleteConfirmModal` (desactivación lógica vs eliminación definitiva), eliminar el archivo muerto `Header.tsx` y unificar duplicación en helpers (`formatCOP`, `getCategoryBadge`) y cliente HTTP (`api.ts`).
- **POR QUÉ:** La auditoría UI/UX y de accesibilidad evidenció clases CSS indefinidas que rompen badges/botones/alertas e inputs de `MonthlySalesView`, texto `.sr-only` visible en pantalla, impresión defectuosa de facturas, diálogos sin cierre con `Escape` ni *focus trap*, botones de solo icono sin `aria-label`, contrastes por debajo de `4.5:1` y código duplicado/muerto en componentes y servicios.

---

## 2. Requisitos Funcionales (Sintaxis EARS)

### Completitud del Sistema Visual y Soporte de Impresión (`theme.css`)
- **RF-001 (Ubiquitous):** El archivo `frontend/src/styles/theme.css` deberá definir los tokens `--color-parchment`, `--color-surface-subtle`, `--color-success`, `--color-success-light` y `--color-success-border`, junto con las clases `.badge-generic`, `.badge-status`, `.badge-inactive`, `.btn-outline`, `.alert`, `.alert-error` y `.sr-only`.
  - *Por qué:* Restaura el estilo editorial Rosewood en categorías dinámicas (`Cuidado Facial`, `Accesorios`), badges de tono e inactivos, botones de reactivación, alertas de validación y ocultamiento visual accesible para lectores de pantalla.

- **RF-002 (Ubiquitous):** El componente `MonthlySalesView.tsx` deberá utilizar `.form-input` y `.form-select` en lugar de `.input-field` / `.input-select`; asimismo, `ProductToolbar.tsx` y `BrandManagementView.tsx` deberán reemplazar `className="hidden sm:inline"` por una clase CSS responsive propia (`.hide-on-xs`) definida en `theme.css`.
  - *Por qué:* Elimina clases Tailwind inoperantes y homogeneiza todos los controles de formulario con el resto de la aplicación.

- **RF-003 (Event-driven):** Cuando el usuario active la impresión desde `InvoiceDetailModal.tsx` (`window.print()`), las reglas `@media print` en `theme.css` deberán ocultar elementos de navegación, cabeceras, backdrops de modal y elementos `.no-print`, renderizando únicamente `.invoice-printable-container` / `.printable-receipt` con márgenes limpios, tipografía legible y colores aptos para papel.
  - *Por qué:* Permite imprimir comprobantes reales desde el navegador sin capturar el fondo oscuro ni botones de la interfaz.

---

### Accesibilidad WCAG 2.1 / 2.2 AA
- **RF-004 (Ubiquitous):** En `frontend/src/styles/theme.css`, los tokens `--color-text-subtle` y `--color-accent-gold` deberán ajustarse (p. ej. `#735663` o `#755865` para texto sutil y `#8E5727` para acento dorado) para garantizar una relación de contraste mínima de `>= 4.5:1` sobre `#FFFFFF`, `--color-canvas` (`#FAF4F6`), `--color-rose-subtle` (`#FAEEF2`) y `--color-accent-gold-light` (`#FAF2EB`).
  - *Por qué:* Cumple el criterio WCAG 1.4.3 en metadatos, placeholders, timestamps y badges de abono parcial.

- **RF-005 (Event-driven):** Mientras esté abierto cualquiera de los modales (`ProductModal`, `QuickSaleModal`, `InvoiceDetailModal`, `BrandManagementModal`, `CategoryManagementModal`, `DeleteConfirmModal`, más el nuevo `ConfirmDialog`) o `LowStockDrawer`, un hook compartido (`useAccessibleModal`) deberá:
  1. Cerrar el diálogo/drawer al pulsar `Escape` (salvo cuando esté bloqueado por una operación en curso si corresponde).
  2. Mantener el foco atrapado (*focus trap*) entre los elementos tabulables del diálogo/drawer al usar `Tab` y `Shift+Tab`.
  3. Enfocar inicialmente el diálogo o su primer control interactivo y restaurar el foco al elemento disparador (`document.activeElement` previo) al cerrarse.
  - *Por qué:* Cumple WCAG 2.1.1 (Teclado), 2.1.2 (Sin trampa de teclado) y 2.4.3 (Orden de foco).

- **RF-006 (Ubiquitous):** Todos los botones de solo icono (botones de cierre `<X />`, limpieza de filtros/búsqueda, `<Edit2 />`, `<Trash2 />`, `<Minus />`, `<Plus />` en `ProductTable`, `ProductGrid`, `ProductToolbar`, `InvoiceHistoryView`, `MonthlySalesView`, `LowStockDrawer` y modales) deberán incluir un `aria-label` descriptivo en español; asimismo, todos los inputs y selects de `QuickSaleModal.tsx`, `InvoiceHistoryView.tsx`, `MonthlySalesView.tsx`, `InvoiceDetailModal.tsx` y `LowStockDrawer.tsx` deberán contar con `<label htmlFor>` vinculado o `aria-label`.
  - *Por qué:* Cumple WCAG 1.3.1 y 4.1.2 permitiendo operación completa mediante lectores de pantalla y dispositivos táctiles.

- **RF-007 (Ubiquitous):** Dentro de la interfaz autenticada, el nombre de marca en `Sidebar.tsx` dejará de usar `<h1>` (pasará a `<p>` o `<span>` estilizado con `.sidebar-brand-title`), y el título de la sección activa en `DesktopTopBar.tsx` / vista principal empleará el único `<h1>` visible de la página; además, `.stock-stepper-btn` ampliará su área interactiva táctil (mínimo `2.25rem × 2.25rem` / `36px` con padding/objetivo cómodo o `44px` en pantallas táctiles `@media (pointer: coarse)`), y `theme.css` incorporará `@media (prefers-reduced-motion: reduce)` anulando animaciones/transiciones continuas.
  - *Por qué:* Corrige la jerarquía semántica de encabezados (WCAG 1.3.1), mejora la usabilidad táctil (WCAG 2.5.8) y protege a usuarios sensibles al movimiento (WCAG 2.3.3).

---

### Mejoras UX, Eliminación de Código Muerto y Refactorización Interna
- **RF-008 (Event-driven):** Cuando una administradora desactive una marca o categoría en `BrandManagementModal.tsx`, `BrandManagementView.tsx`, `CategoryManagementModal.tsx` o `CategoryManagementView.tsx`, la aplicación deberá mostrar un modal de confirmación estilizado con el diseño Rosewood (`ConfirmDialog`) en reemplazo total de `window.confirm()`.
  - *Por qué:* Unifica la experiencia visual, evita bloqueos del hilo JS nativo y hereda automáticamente accesibilidad por teclado (`Escape` + *focus trap*).

- **RF-009 (Ubiquitous):** Ningún componente de interfaz visible (`ProductModal.tsx`, `LowStockDrawer.tsx`, `BrandManagementModal.tsx`, `CategoryManagementModal.tsx`, `ProductGrid.tsx`, `ProductTable.tsx`, `DeleteConfirmModal` en `StateViews.tsx`) deberá exponer rutas técnicas de API REST (`GET /marcas`, `GET /categorias`, `GET /producto/acabarse`, `POST /...`, `PATCH /...`) en textos o `title` dirigidos al usuario final; además, `DeleteConfirmModal` deberá explicar con precisión que los productos con facturas históricas se desactivan lógicamente mientras que los productos sin historial se eliminan del catálogo.
  - *Por qué:* Mantiene lenguaje comercial comprensible en español y honestidad funcional alineada con el Principio 5 de la Constitución.

- **RF-010 (Ubiquitous):** El componente sin uso `frontend/src/components/Header.tsx` deberá eliminarse del repositorio; la función `formatCOP` deberá centralizarse en `frontend/src/utils/formatters.ts` (manteniendo re-export en `pdfGenerator.ts` para compatibilidad), `getCategoryBadge` deberá centralizarse en un helper/componente reutilizable (eliminando copias en `ProductGrid`, `ProductTable` y `LowStockDrawer`), y el cliente HTTP `frontend/src/services/api.ts` deberá extraer helpers internos compartidos para peticiones autenticadas con CSRF, parsing uniforme de `ApiError` y manejo de errores.
  - *Por qué:* Reduce duplicación y deuda técnica preservando intactos los contratos públicos y pruebas existentes.

---

## 3. Fuera de Alcance
Los siguientes elementos corresponden a la `spec 013` del roadmap ([roadmap-specs-auditoria.md](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/docs/roadmap-specs-auditoria.md)) y quedan excluidos de la Spec 012:
1. Migraciones Flyway, índices SQL, `BigDecimal`, `@EntityGraph`, paginación en backend o `spring.jpa.open-in-view=false`.
2. Code-splitting con `React.lazy()`, importación dinámica de `jspdf`, optimización de `logo-dunamis.webp`, recarga selectiva tras ajustes de stock, `robots.txt` y metadatos SEO en `index.html`.
3. Incorporación de librerías externas de UI o pruebas en `frontend/package.json`.

---

## 4. Casos Límite y Consideraciones de Compatibilidad (Brownfield)
1. **Pruebas unitarias existentes sin DOM real (`api.test.ts`, `loginScreen.test.ts`, `inventoryStatusBar.test.ts`):** La extracción de helpers internos en `api.ts` debe conservar exactamente las firmas, códigos de estado (`status`), mensajes por defecto y comportamiento CSRF validados por `api.test.ts`. Igualmente, `useAccessibleModal` no debe acceder a `document`/`window` fuera de `useEffect` para permitir SSR/tests con `renderToStaticMarkup` sin errores.
2. **Retrocompatibilidad de `formatCOP`:** `InvoiceDetailModal.tsx`, `InvoiceHistoryView.tsx`, `MonthlySalesView.tsx` y scripts externos importan `formatCOP` desde `../services/pdfGenerator`. Se mantendrá `export { formatCOP } from '../utils/formatters'` en `pdfGenerator.ts` además de actualizar progresivamente los imports directos si conviene.
3. **Diálogo anidado de confirmación sobre modal:** Al desactivar una marca/categoría dentro de `BrandManagementModal` o `CategoryManagementModal`, `ConfirmDialog` debe renderizarse con `z-index` superior al del modal base y devolver el foco al botón que disparó la acción dentro del modal subyacente al cancelarse o completarse.
4. **Categorías históricas enum y personalizadas:** `getCategoryBadgeMeta` debe soportar tanto strings directos (`'ROSTRO'`, `'Ojos'`, `'Cuidado Facial'`) como objetos `{ id, nombre, activa }` sin lanzar error ante `null`/`undefined`.

---

## 5. Criterios de Finalización (Definition of Done)
1. **Sistema Visual & Impresión:**
   - Cero referencias a clases CSS indefinidas (`.badge-generic`, `.badge-inactive`, `.btn-outline`, `.alert-error`, `.sr-only`, `.input-field`, `.input-select`, `hidden sm:inline`) ni tokens CSS indefinidos (`--color-parchment`, `--color-surface-subtle`, `--color-success`).
   - Presencia verificada de `@media print` y `@media (prefers-reduced-motion: reduce)` en `theme.css`.
   - `--color-text-subtle` y `--color-accent-gold` verificados matemáticamente con contraste `>= 4.5:1` sobre `#FFFFFF`, `--color-canvas`, `--color-rose-subtle` y `--color-accent-gold-light`.
2. **Accesibilidad & UX:**
   - `window.confirm()` eliminado en todo `frontend/src/`.
   - Rutas de API eliminadas de textos visibles/atributos `title` en componentes de producción.
   - `Header.tsx` eliminado y cero duplicación de `formatCOP` / `getCategoryBadge`.
   - Hook `useAccessibleModal` aplicado en los modales y `LowStockDrawer`, con pruebas unitarias dedicadas para `formatters.ts`, `ConfirmDialog` y `CategoryBadge` (registradas en `frontend/package.json` sin nuevas dependencias).
3. **Calidad y Gate Full:**
   - `npm --prefix frontend run lint` con **0 errores y 0 advertencias**.
   - `npm --prefix frontend run build` limpio.
   - `npm --prefix frontend test` pasando el **100%** de suites (existentes + nuevas).
   - `powershell -ExecutionPolicy Bypass -File .agents/harness/scripts/verify_gate.ps1 -Gate full` en estado **APROBADO**.
