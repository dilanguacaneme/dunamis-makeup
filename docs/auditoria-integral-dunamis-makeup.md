# Informe de Auditoría Integral — Dunamis Makeup

**Fecha de auditoría:** 2026-12-14  
**Rama auditada:** `developer` (commit `8472575`)  
**Alcance:** Auditoría completa sin modificación de código fuente sobre backend (Spring Boot 4 / Java 17), frontend (React 19 / TypeScript / Vite), base de datos (PostgreSQL / JPA), configuración de despliegue y documentación SDD.

---

## 1. Resumen Ejecutivo y Resultados de Verificación

### Estado de Verificaciones Automatizadas Ejecutadas
| Verificación | Comando ejecutado | Resultado observado |
|---|---|---|
| **Backend Tests (JUnit 5 + MockMvc + H2)** | `.\mvnw.cmd test` | **PASS** — `209` tests ejecutados, `0` fallos, `0` errores, `0` omitidos (39.636 s) |
| **Frontend Linter (`oxlint`)** | `npm --prefix frontend run lint` | **PASS** — `0` advertencias, `0` errores sobre 29 archivos (125 ms) |
| **Frontend Typecheck & Build (`tsc -b && vite build`)** | `npm --prefix frontend run build` | **PASS con alerta de tamaño** — bundle principal `844.50 kB` (`242.83 kB` gzip) > `500 kB` |
| **Frontend Unit Tests (`node --test`)** | `npm --prefix frontend test` | **FAIL** — `23` tests en 8 suites: `22` pasan, **`1` falla** (`demoStore.test.ts:307`) |

### Evaluación Global por Dimensión
| Dimensión | Nivel de Madurez | Hallazgos Críticos / Altos | Hallazgos Medios / Bajos |
|---|---|---|---|
| **1. Funcional (QA)** | Medio-Alto | 4 (test roto en `demoStore`, filtro fecha roto, anuladas en reporte mensual, tono/marca ausentes en factura) | 6 |
| **2. Código** | Alto en Backend / Medio en Frontend | 2 (clases CSS y variables indefinidas en UI, `@PreAuthorize` sin `@EnableMethodSecurity`) | 6 |
| **3. Seguridad** | Alto (sólida base OWASP) | 2 (cookie `JSESSIONID` manual sin `Secure`/`SameSite`, ausencia de bloqueo/concurrencia en stock) | 5 |
| **4. Rendimiento** | Medio | 3 (bundle JS `844.5 kB` sin code-splitting, N+1 en listado de facturas, recarga de 6 endpoints por cada mutación) | 4 |
| **5. UI / UX** | Medio-Alto | 3 (clases rotas para categorías dinámicas e inactivos, sin `@media print`, `window.confirm` nativo) | 4 |
| **6. Base de Datos** | Medio | 3 (`ddl-auto=update` sin Flyway, `Double` en columnas monetarias, ausencia de índices en FKs) | 4 |
| **7. Accesibilidad (WCAG)** | Medio-Bajo | 3 (contraste insuficiente en `--color-text-subtle` y `--color-accent-gold`, modales sin `Escape`/focus-trap, botones sin `aria-label`) | 4 |
| **8. SEO** | Bajo (esperado en app privada, mejorable en portal público) | 1 (ausencia de `noindex`/robots para panel privado o metadatos OG/description) | 4 |

---

## 2. Auditoría Funcional (QA)

### 2.1 Fallo Activo en Pruebas Automatizadas del Frontend
1. **[CRÍTICO] Test unitario roto en `frontend/src/services/__tests__/demoStore.test.ts:305-308`:**
   - El test `debe anular factura y restituir automáticamente el stock de los productos` falla con `TypeError: Cannot read properties of undefined (reading 'id')` en la línea `307`:
     ```ts
     const prodId = inv.detalles![0].producto.id;
     ```
   - **Causa raíz:** En el commit `2512f3c`, `INITIAL_DEMO_INVOICES` en [demoData.ts](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/services/demoData.ts#L166-L183) fue migrado al formato plano del backend (`productoId`, `productoNombre`, `precioUnitario`), eliminando el objeto anidado `producto`, pero `demoStore.test.ts` no fue actualizado.
2. **[ALTO] Cobertura de pruebas frontend insuficiente respecto a Spec 001 y Constitución (Principio 9):**
   - El único archivo de pruebas en el frontend es [demoStore.test.ts](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/services/__tests__/demoStore.test.ts).
   - No existen pruebas automatizadas para el cliente HTTP ([api.ts](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/services/api.ts)) ni para ningún componente crítico (`LoginScreen.tsx`, `QuickSaleModal.tsx`, `InvoiceDetailModal.tsx`, `MonthlySalesView.tsx`, `ProductModal.tsx`), incumpliendo el *Definition of Done* §2 de [001-auth-session-rbac.spec.md](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/specs/spec%20001/001-auth-session-rbac.spec.md#L97-L101).

### 2.2 Defectos Funcionales Detectados en Flujos de Negocio
3. **[ALTO] Filtro por fecha inutilizable en [InvoiceHistoryView.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/components/InvoiceHistoryView.tsx#L58-L60):**
   - La condición `if (inv.fecha !== dateFilter) return false;` compara una igualdad exacta contra `YYYY-MM-DD` (valor emitido por `<input type="date">`).
   - Sin embargo, tanto el backend (`Factura.fecha` de tipo `LocalDateTime`, ej. `"2026-12-14T17:08:25.123456"`) como `demoStore.createInvoice()` (`new Date().toISOString()`, ej. `"2026-12-14T22:15:00.000Z"`) incluyen componente horario. Solo coinciden las 6 facturas semilla estáticas de `INITIAL_DEMO_INVOICES` (`'2026-10-15'`). Ninguna venta real puede filtrarse por fecha.
4. **[ALTO] Facturas anuladas contaminan métricas y listados en [MonthlySalesView.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/components/MonthlySalesView.tsx#L73-L157):**
   - `monthInvoices` y `monthlyTotals` no excluyen facturas con `inv.anulada === true` (a diferencia de `InvoiceHistoryView.tsx`).
   - Como resultado, las ventas anuladas suman en **Total Facturado**, **Recaudo Efectivo**, **Saldo Pendiente**, **Ticket Promedio** y conteo de facturas. Además, `getPaymentBadge` ([MonthlySalesView.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/components/MonthlySalesView.tsx#L159-L239)) no contempla el estado `anulada`, mostrando la factura anulada como `Pagada` o `Pendiente`.
5. **[ALTO] Incumplimiento funcional de Spec 009 (RF-015) en detalle de factura y PDF:**
   - [InvoiceDetailModal.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/components/InvoiceDetailModal.tsx#L498-L509) y [pdfGenerator.ts](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/services/pdfGenerator.ts#L150-L153) leen `detalle.producto?.tono` y `detalle.producto?.marca`.
   - No obstante, [DetalleFacturaResponse.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/dto/factura/DetalleFacturaResponse.java#L5-L12) únicamente devuelve `{ id, productoId, productoNombre, precioUnitario, cantidad, subtotal }` (sin `producto`, `tono` ni `marca`), y `demoData.ts` también omite `producto`. Por tanto, el tono y la marca **nunca** se visualizan ni en el comprobante modal ni en el PDF descargado.
6. **[ALTO] Violación potencial de stock no negativo en `demoStore.createInvoice` ([demoData.ts](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/services/demoData.ts#L754-L790)):**
   - En FASE 1 se valida `product.cantidad < item.cantidad` por cada línea sin acumular cantidades de líneas que repiten el mismo `producto.id`. En FASE 2 se resta secuencialmente (`product.cantidad -= item.cantidad`). Si el usuario añade dos líneas del mismo producto en `QuickSaleModal`, `demoStore` puede dejar `cantidad < 0` (violando el Principio 4 de la Constitución). En backend `FacturaService.java:59-68` sí consolida correctamente mediante `cantidadesPorProducto.merge`.
7. **[MEDIO] Medio de pago inicial fijo en `EFECTIVO` en [QuickSaleModal.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/components/QuickSaleModal.tsx#L180-L190):**
   - Aunque [CrearFacturaRequest.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/dto/factura/CrearFacturaRequest.java#L25-L27) y [FacturaService.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/service/FacturaService.java#L127-L141) soportan `medioPagoInicial` (`EFECTIVO`, `TRANSFERENCIA`, `NEQUI`, `DAVIPLATA`, `TARJETA`, `OTRO`) y `notasPago`, el modal de venta rápida envía `medioPagoInicial: 'EFECTIVO'` fijo y no permite registrar notas ni elegir medio de pago al emitir la factura.
8. **[MEDIO] Cálculo de abono parcial inconsistente al limpiar input en [QuickSaleModal.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/components/QuickSaleModal.tsx#L121-L128):**
   - Si el usuario elige "Abono Parcial" y borra temporalmente el valor del input (`abonoParcialMonto === ''`), `valorAbonadoCalculado` vuelve silenciosamente a `Math.round(totalFactura / 2)` en la vista previa del resumen.
9. **[MEDIO] Estado residual tras cerrar sesión en [App.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/App.tsx#L339-L358):**
   - `handleLogout` limpia `products`, `brands`, `invoices`, `totalInventory` y `lowStockProducts`, pero **no** reinicia `categories` (`setCategories([])`), `activeTab` (`setActiveTab('inventory')`) ni `showInactiveProducts` (`setShowInactiveProducts(false)`). Si una `ADMIN` cierra sesión en la pestaña `categories` e inicia sesión una `VENDEDOR`, aterrizará en la vista `"Acceso Restringido"`.
10. **[MEDIO] Fallback silencioso de categorías en modo conectado ([App.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/App.tsx#L148-L151)):**
    - `inventoryApi.getCategories(currentDemoState).catch(() => demoStore.getCategories())` oculta errores `401`/`500` del endpoint `/categorias` mezclando categorías locales del `demoStore` dentro de una sesión real conectada al backend, lo que puede provocar desincronización de IDs al crear o editar productos.
11. **[BAJO] Deuda funcional conocida sin módulo de gestión de usuarios (`VENDEDOR`):**
    - Como documenta [checklist-sdd.md](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/docs/checklist-sdd.md#L64), no existe pantalla ni endpoint para crear, listar o desactivar vendedoras; solo existen las dos cuentas administradoras sembradas por variables de entorno (`maryuri`, `caterin`).
12. **[BAJO] Desalineación documental (`AGENTS.md`, `README.md`):**
    - `AGENTS.md` exige trabajar sobre la rama `intregacion-sdd`, pero la rama activa del repositorio es `developer`.
    - [README.md](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/README.md#L158-L177) documenta endpoints y rutas inexistentes (`PATCH /factura/{id}/cancelar` cuando el real es `POST /factura/{id}/anular`; `GET /producto/total-inventario` como `Admin` cuando `SecurityConfig` permite `VENDEDOR`; `frontend/src/context/` y `frontend/src/store/` que no existen; estado `PAGADO_PARCIAL` cuando es `ABONO_PARCIAL`; y payloads RFC 7807 cuando `ErrorResponse` usa `{ error, message, timestamp, detalles }`).

---

## 3. Auditoría de Código y Arquitectura

### 3.1 Aspectos Positivos
- **Contratos API limpios:** Todos los controladores reciben y retornan `record` DTOs inmutables con `jakarta.validation` (`@NotBlank`, `@Pattern`, `@Min`, `@DecimalMin`, `@AssertTrue`), sin exponer entidades JPA directamente (Principio 2).
- **Manejo centralizado de errores:** [GlobalExceptionHandler.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/controller/GlobalExceptionHandler.java) estandariza 12 familias de excepciones bajo [ErrorResponse.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/dto/common/ErrorResponse.java) sin fugas de stack traces.
- **Calidad estática:** `oxlint` con 0 advertencias y `tsc -b` limpio.

### 3.2 Deuda Técnica y Code Smells
1. **[ALTO] Anotación `@PreAuthorize` inactiva en [FacturaController.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/controller/FacturaController.java#L56):**
   - `anularFactura` está anotado con `@PreAuthorize("hasRole('ADMIN')")`, pero ni [SecurityConfig.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/config/SecurityConfig.java#L37) ni [DunamisMakeupApplication.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/DunamisMakeupApplication.java#L6) declaran `@EnableMethodSecurity`. La protección actual depende exclusivamente de la regla HTTP en `SecurityConfig.java:53`; la anotación a nivel de método es un no-op engañoso.
2. **[ALTO] Clases CSS y variables de diseño inexistentes en [theme.css](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/styles/theme.css):**
   - Se utilizan múltiples selectores y custom properties no definidos en ninguna hoja de estilos (verificado con búsqueda exhaustiva en `theme.css`, `index.css` y `App.css`):
     - Clases sin definir: `.badge-generic` (`ProductTable.tsx:39`, `ProductGrid.tsx:39`, `LowStockDrawer.tsx:31`), `.badge-status` y `.badge-inactive` (`ProductTable.tsx:91`, `ProductGrid.tsx:90`, `CategoryManagementModal.tsx:360`, `CategoryManagementView.tsx:496`), `.btn-outline` (`ProductTable.tsx:179`, `ProductGrid.tsx:205`), `.btn` (`CategoryManagementModal.tsx:225,328,425`, `CategoryManagementView.tsx:464`), `.alert` y `.alert-error` (`CategoryManagementModal.tsx:205`), `.input-select` e `.input-field` (`MonthlySalesView.tsx:305,659,686`), `.sr-only` (`MonthlySalesView.tsx:838,848`), `.hidden` y `.sm:inline` (clases tipo Tailwind sin Tailwind instalado en `ProductToolbar.tsx:252,275` y `BrandManagementView.tsx:534,549,564`).
     - Variables CSS indefinidas: `--color-parchment` (`ProductTable.tsx:81`, `ProductGrid.tsx:122`), `--color-surface-subtle` (`CategoryManagementModal.tsx:300`, `CategoryManagementView.tsx:436`), `--color-success` (`CategoryManagementModal.tsx:389`, `CategoryManagementView.tsx:524`).
3. **[MEDIO] Código muerto y sobrecargas legacy:**
   - [Header.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/components/Header.tsx) (385 líneas) no está importado ni usado en ninguna parte de la aplicación; fue reemplazado por `Sidebar` + `DesktopTopBar` + `MobileHeader`.
   - [CategoriaProducto.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/entity/CategoriaProducto.java) y métodos basados en entidades JPA en [MarcaService.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/service/MarcaService.java#L48-L102) y [ProductoService.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/service/ProductoService.java#L194-L263) permanecen sin uso desde controladores REST (solo para tests/compatibilidad).
4. **[MEDIO] Duplicación severa de código en Frontend y Backend:**
   - **Frontend:** `BrandManagementModal.tsx` vs `BrandManagementView.tsx`, y `CategoryManagementModal.tsx` vs `CategoryManagementView.tsx` duplican casi íntegramente formularios, validaciones, estados y listado. `formatCOP` está redefinido en `pdfGenerator.ts`, `ProductTable.tsx`, `ProductGrid.tsx`, `ProductModal.tsx`, `QuickSaleModal.tsx` e `InventoryStatusBar.tsx` (6 copias). `getCategoryBadge` está duplicado en `ProductTable.tsx`, `ProductGrid.tsx` y `LowStockDrawer.tsx`.
   - **API client ([api.ts](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/services/api.ts)):** Repite en ~10 métodos la secuencia `ensureCsrf()`, lectura de `XSRF-TOKEN`, headers y parsing manual de `ErrorResponse`.
   - **Backend:** `normalizarNombre` está duplicado en `CategoriaService`, `MarcaService` y `ProductoService`.
5. **[MEDIO] Inconsistencia en inyección de dependencias y tipos monetarios:**
   - `ProductoController`, `FacturaController`, `ProductoService` y `FacturaService` usan `@Autowired` por campo, dificultando inmutabilidad (`final`) y pruebas sin reflexión, mientras `Categoria*`, `Marca*` y `AuthController` usan inyección por constructor.
   - Los importes monetarios en backend usan `Double` / `double` (aritmética binaria flotante), obligando a compensaciones como `if (nuevoSaldo <= 0.001)` en [FacturaService.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/service/FacturaService.java#L182).
6. **[BAJO] Tipado laxo en TypeScript (`any`):**
   - `api.ts` y múltiples componentes capturan errores con `catch (err: any)` y construyen payloads con `const bodyPayload: any = {}`, perdiendo seguridad de tipos ante cambios de DTOs.

---

## 4. Auditoría de Seguridad

### 4.1 Controles Bien Implementados
- **Hashing de contraseñas:** `BCryptPasswordEncoder(12)` en [SecurityConfig.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/config/SecurityConfig.java#L90) y política mínima de 12 caracteres al inicializar cuentas en [UsuariosIniciales.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/service/UsuariosIniciales.java#L56-L58).
- **Protección CSRF SPA:** `CookieCsrfTokenRepository.withHttpOnlyFalse()` con `SpaCsrfTokenRequestHandler` (`XorCsrfTokenRequestAttributeHandler` + `CsrfTokenRequestAttributeHandler`), validado en pruebas de integración (`AuthCsrfIntegrationTest`).
- **Principio de menor privilegio y anti-enumeración:** `anyRequest().hasRole("ADMIN")`; login devuelve mensaje unificado `401` tanto para usuario inexistente, clave incorrecta o usuario inactivo (`AuthLoginIntegrationTest`).
- **Segregación de datos (IDOR mitigado en Facturas):** `VENDEDOR` solo lista sus propias facturas y al consultar, listar abonos o registrar abonos sobre una factura ajena recibe `404`/`403` (`FacturaService.java:154-156, 202-204, 223`).
- **Secretos fuera del repositorio:** credenciales de DB y admins provistas por variables de entorno en `application.properties`.

### 4.2 Vulnerabilidades y Brechas de Seguridad
1. **[ALTO] Gestión manual de cookie `JSESSIONID` sin flags `Secure` ni `SameSite` ([AuthController.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/controller/AuthController.java#L67-L70)):**
   - Tras autenticar e invalidar la sesión previa, `AuthController.login` construye manualmente `Cookie jsessionCookie = new Cookie("JSESSIONID", newSession.getId())` configurando únicamente `Path="/"` y `HttpOnly=true`.
   - Esto omite `Secure` y `SameSite=Lax` (pudiendo sobrescribir los atributos de `server.servlet.session.cookie.same-site=lax` definidos en `application.properties`) y genera un segundo `Set-Cookie` redundante respecto al emitido por el contenedor Tomcat. Además, falta `server.forward-headers-strategy=framework` para respetar HTTPS detrás del proxy inverso de Render/Vercel.
2. **[ALTO] Condiciones de carrera (Race Conditions) en operaciones financieras y de stock:**
   - Ni [Producto.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/entity/Producto.java) ni [Factura.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/entity/Factura.java) poseen `@Version` (bloqueo optimista) ni los repositorios usan `@Lock(LockModeType.PESSIMISTIC_WRITE)` en transacciones de venta o abono.
   - Dos peticiones simultáneas en `POST /factura/crear` sobre la última unidad de un producto pueden leer `cantidad = 1`, superar ambas la validación y generar stock negativo o inconsistencia contable. Igualmente, dos llamadas concurrentes a `POST /factura/{id}/abonos` pueden generar sobrepago.
3. **[MEDIO] Expiración de sesión y limpieza de cookie CSRF incompletas respecto a Spec 001:**
   - `application.properties` no configura `server.servlet.session.timeout=120m` (usa el default de 30 minutos de Spring Boot, contradiciendo Spec 001 RF-008/RF-009).
   - `AuthController.logout` ([AuthController.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/controller/AuthController.java#L100-L105)) solo expira `JSESSIONID` y no limpia explícitamente `XSRF-TOKEN` (`MaxAge=0`), incumpliendo Spec 001 RF-010.
4. **[MEDIO] Ausencia de limitación de tasa (Rate Limiting) en `/api/auth/login`:**
   - No existe bloqueo temporal por intentos fallidos ni rate limiting a nivel de aplicación/filtro, dejando el endpoint de login expuesto a ataques automatizados de fuerza bruta o relleno de credenciales.
5. **[MEDIO] Contenedor Docker ejecutándose como `root` ([Dockerfile](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/Dockerfile)):**
   - La etapa runtime (`eclipse-temurin:17-jre-jammy`) no define un usuario no privilegiado (`USER`), ni `HEALTHCHECK`, y ejecuta `mvn clean package -DskipTests` omitiendo la suite de seguridad durante la construcción de la imagen.
6. **[BAJO] Ausencia de cabeceras de seguridad CSP y `Permissions-Policy`:**
   - Ni `SecurityConfig.java` ni `vercel.json` configuran `Content-Security-Policy` ni `Permissions-Policy` para mitigar impacto de eventuales inyecciones XSS o carga de recursos no autorizados.
7. **[BAJO] Exposición de endpoint `GET /producto/total-inventario` a rol `VENDEDOR`:**
   - [SecurityConfig.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/config/SecurityConfig.java#L51) autoriza `GET /producto/**` a `ADMIN` y `VENDEDOR`, permitiendo que una vendedora consulte la valuación financiera total del inventario aunque `README.md` y la lógica de negocio indiquen restringir datos financieros sensibles a `ADMIN`.

---

## 5. Auditoría de Rendimiento

### 5.1 Frontend
1. **[ALTO] Bundle monolítico de `844.50 kB` sin Code-Splitting:**
   - `npm --prefix frontend run build` reporta advertencia oficial de Vite sobre chunks > 500 kB:
     - `dist/assets/index-1MU_mqdn.js`: **`844.50 kB`** (`242.83 kB` gzip)
     - `dist/assets/html2canvas-C7aGYbVg.js`: `199.45 kB` (`46.76 kB` gzip)
     - `dist/assets/index.es-JpbhzzP6.js`: `151.38 kB` (`48.89 kB` gzip)
     - `dist/assets/purify.es-BZxk_wWO.js`: `29.02 kB` (`11.45 kB` gzip)
   - **Causa:** [App.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/App.tsx#L19-L39) importa de forma síncrona todas las vistas (`MonthlySalesView`, `InvoiceHistoryView`, `BrandManagementView`, `CategoryManagementView`) y todos los modales. Además, `InvoiceHistoryView` y `MonthlySalesView` importan estáticamente `pdfGenerator.ts` (que arrastra `jspdf` junto con `html2canvas` y `dompurify` pese a no usar `doc.html()`). Cargar `pdfGenerator` vía `import()` dinámico al descargar PDF y usar `React.lazy()` reduciría drásticamente el bundle inicial.
2. **[ALTO] Cascada de 7 peticiones HTTP tras cada micro-operación ([App.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/App.tsx#L128-L160)):**
   - Cada vez que la administradora pulsa `+1` o `-1` en el stepper de stock (`handleQuickAdjustStock`), `loadData()` vuelve a ejecutar `checkBackendHealth()` + 6 llamadas `Promise.all` (`getProducts`, `getTotalInventory`, `getLowStockProducts`, `getBrands`, `getCategories`, `getInvoices`). Re-descargar todo el historial de facturas, marcas y categorías por un ajuste de +1 unidad genera latencia perceptible y carga innecesaria en Render/PostgreSQL.
3. **[MEDIO] Logo sin optimizar (`133,440 bytes`):**
   - [logo-dunamis.webp](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/public/logo-dunamis.webp) pesa ~130 KB aunque se renderiza en contenedores de `35px` a `72px` (`MobileHeader`, `Sidebar`, `LoginScreen`), sin atributos `width`, `height` ni `decoding="async"`.
4. **[MEDIO] Ausencia de paginación o virtualización en listados:**
   - `ProductTable`, `ProductGrid`, `InvoiceHistoryView` y `MonthlySalesView` renderizan el 100% de las filas en el DOM. Al superar 200-500 productos o facturas, los re-renders en cada tecla de `searchQuery` (sin debounce) degradarán la fluidez en dispositivos móviles.

### 5.2 Backend
5. **[ALTO] Problema N+1 en consultas de Facturas ([FacturaService.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/service/FacturaService.java#L213-L237)):**
   - `Factura.detalles` y `Factura.abonos` tienen `FetchType.LAZY`, mientras `DetalleFactura.producto` y `Producto.marca`/`categoria` son `EAGER`. Al listar $N$ facturas y mapear `FacturaResponse.fromEntity()`, Hibernate dispara consultas adicionales por cada factura para cargar `detalles`, `abonos` y cada `producto` asociado. Se recomienda `@EntityGraph` o consultas `JOIN FETCH` / `@BatchSize`.
6. **[ALTO] Endpoints de listado sin paginación:**
   - `GET /producto/obtener-productos`, `GET /factura/obtener-facturas`, `GET /marcas` y `GET /categorias` retornan listas completas sin `Pageable`, aumentando consumo de memoria JVM y payload JSON conforme crezca la base de datos.
7. **[MEDIO] `spring.jpa.open-in-view` habilitado por defecto y arranque costoso en `CategoriasIniciales`:**
   - [application.properties](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/resources/application.properties) no define `spring.jpa.open-in-view=false`, manteniendo conexiones JDBC abiertas durante la serialización HTTP.
   - [CategoriasIniciales.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/service/CategoriasIniciales.java#L37-L51) invoca `productoRepository.findAll()` **dos veces** en cada arranque del servidor para revisar nulos históricos.
8. **[BAJO] JVM en Docker sin límites explícitos de memoria:**
   - [Dockerfile](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/Dockerfile#L16) lanza `java -jar app.jar` sin `-XX:MaxRAMPercentage=75.0` ni `UseSerialGC`/`G1GC` ajustado para instancias pequeñas (ej. 512 MB en Render).

---

## 6. Auditoría UI / UX

### 6.1 Fortalezas
- Sistema de diseño editorial **Rosewood / Palo de Rosa** consistente en [theme.css](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/styles/theme.css), tipografía diferenciada (`Outfit` para títulos, `Plus Jakarta Sans` para cuerpo), cifras alineadas con `tabular-nums`, estados de carga (`TableSkeleton`), estados vacíos (`EmptyState`) y banner inequívoco en modo demo (`DemoNoticeBanner`).

### 6.2 Defectos Visuales y de Experiencia de Usuario
1. **[ALTO] Categorías dinámicas y estados inactivos visualmente rotos:**
   - Al crear o listar productos de categorías distintas a `Rostro`/`Ojos`/`Labios`/`Cejas` (como `Cuidado Facial` o `Accesorios`, sembradas por defecto), `getCategoryBadge()` asigna `className="badge-category badge-generic"`, pero `.badge-generic` no existe en `theme.css`. El badge pierde fondo y borde diferenciados.
   - Lo mismo ocurre con el botón **Reactivar** (`.btn-outline`), badge **Inactivo/a** (`.badge-status badge-inactive`), badge de **Tono** (`backgroundColor: var(--color-parchment)` indefinido -> fondo transparente), y alertas/botones en [CategoryManagementModal.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/components/CategoryManagementModal.tsx#L205-L225).
2. **[ALTO] Vista `MonthlySalesView` sin estilos de inputs y con texto `.sr-only` visible:**
   - [MonthlySalesView.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/components/MonthlySalesView.tsx#L305-L686) aplica `className="input-field"` e `input-select` en lugar de `form-input` / `form-select`, dejando el selector de mes, búsqueda y filtro de pago sin padding, bordes ni tipografía del sistema de diseño.
   - En las líneas `838` y `848`, `<span className="sr-only">Ver detalle</span>` y `<span className="sr-only">PDF</span>` se muestran visibles en pantalla al no existir la clase `.sr-only`.
3. **[ALTO] Botón "Imprimir" sin estilos `@media print` ([InvoiceDetailModal.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/components/InvoiceDetailModal.tsx#L114-L210)):**
   - Aunque existen las clases `.no-print`, `.invoice-printable-container` y `.printable-receipt`, no hay reglas `@media print` en CSS. Al pulsar "Imprimir", el navegador imprime el overlay oscuro del modal, los botones de acción y la interfaz trasera cortada.
4. **[MEDIO] Diálogos nativos `window.confirm()` en gestión de Marcas y Categorías:**
   - [BrandManagementModal.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/components/BrandManagementModal.tsx#L117), [BrandManagementView.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/components/BrandManagementView.tsx#L89), [CategoryManagementModal.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/components/CategoryManagementModal.tsx#L117) y [CategoryManagementView.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/components/CategoryManagementView.tsx#L89) usan `window.confirm()`, rompiendo la estética y fluidez frente a `DeleteConfirmModal` y la confirmación embebida de `InvoiceDetailModal`.
5. **[MEDIO] Jerga técnica de endpoints expuesta en la interfaz de usuario:**
   - Textos visibles al usuario final incluyen rutas de API: `"Marcas activas (GET /marcas)"` (`ProductModal.tsx:296`), `"Categorías activas (GET /categorias)"` (`ProductModal.tsx:336`), `"Referencias con 0 unidades en inventario (GET /producto/acabarse)"` (`LowStockDrawer.tsx:88`), `"POST /marcas · PATCH /marcas/{id}"` (`BrandManagementModal.tsx:193`), `"POST /categorias · PATCH /categorias/{id}"` (`CategoryManagementModal.tsx:193`).
6. **[MEDIO] Copy engañoso en confirmación de borrado ([DeleteConfirmModal.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/components/StateViews.tsx#L239-L244)):**
   - El diálogo advierte `"¿Estás segura de eliminar permanentemente..."` y `"no se puede deshacer"`, incluso cuando el producto tiene historial de facturas y solo será desactivado lógicamente (y el toast de `App.tsx:447` dice `"Producto Desactivado"`).
7. **[BAJO] Experiencia móvil en tablas y utilidades responsive inexistentes:**
   - `ProductToolbar.tsx:252,275` y `BrandManagementView.tsx:534,549,564` usan `className="hidden sm:inline"` (inoperante sin Tailwind). En móviles estrechos, los encabezados y botones de tablas siguen dependiendo de scroll horizontal.

---

## 7. Auditoría a la Base de Datos

Modelo inspeccionado en entidades JPA ([Usuario.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/entity/Usuario.java), [Marca.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/entity/Marca.java), [Categoria.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/entity/Categoria.java), [Producto.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/entity/Producto.java), [Factura.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/entity/Factura.java), [DetalleFactura.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/entity/DetalleFactura.java), [AbonoFactura.java](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/java/com/dunamis/makeup/entity/AbonoFactura.java)) y [application.properties](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/src/main/resources/application.properties):

1. **[ALTO] Gestión de esquema con `spring.jpa.hibernate.ddl-auto=update` sin migraciones versionadas:**
   - No hay Flyway ni Liquibase. En PostgreSQL productivo, `ddl-auto=update` no gestiona renombres de columnas, borrado de columnas obsoletas ni migraciones de datos complejas de forma transaccional y auditable (de hecho, obligó a añadir `columnDefinition = "varchar(20) default 'NO_APLICA'"` en `Producto.tono` y backfill en Java al arranque).
2. **[ALTO] Precisión financiera en `Double` (`double precision` en PostgreSQL):**
   - Campos críticos (`Producto.precio`, `Producto.totalProducto`, `Factura.total`, `Factura.valorAbonado`, `Factura.saldoPendiente`, `DetalleFactura.precioUnitario`, `DetalleFactura.subtotal`, `AbonoFactura.monto`) se mapean como `Double` en lugar de `BigDecimal` (`NUMERIC(12,2)`). A escala contable, esto introduce errores de punto flotante.
3. **[ALTO] Ausencia total de índices explícitos (`@Table(indexes = ...)`):**
   - PostgreSQL **no** crea índices automáticamente sobre llaves foráneas ni columnas de consulta frecuente. Faltan índices en:
     - `producto(activo)`, `producto(cantidad)`, `producto(marca_id)`, `producto(categoria_id)`
     - `factura(vendedor_usuario)`, `factura(fecha DESC, id DESC)`, `factura(anulada)`, `factura(estado_pago)`
     - `detalle_factura(factura_id)`, `detalle_factura(producto_id)`
     - `abono_factura(factura_id, fecha, id)`
   - Además, las búsquedas `IgnoreCase` (`findByNombreIgnoreCase`, `findByNombreUsuarioIgnoreCase`, `findByVendedorUsuarioIgnoreCase...`) generan `LOWER(col) = LOWER(?)` en SQL, que no aprovecha índices B-Tree estándar salvo índices funcionales (`LOWER(nombre)`).
4. **[MEDIO] Ausencia de restricciones `CHECK` a nivel DDL:**
   - Las reglas `cantidad >= 0`, `precio >= 0`, `monto > 0`, `saldo_pendiente >= 0` viven solo en Bean Validation/Java; si una consulta externa o script toca PostgreSQL, no hay `CHECK` constraint que proteja la integridad física.
5. **[MEDIO] Dato derivado redundante (`producto.total_producto`):**
   - `totalProducto` (`precio * cantidad`) se almacena en tabla y se recalcula manualmente en `ProductoService` y `FacturaService`, con riesgo de desincronización frente a actualizaciones externas.
6. **[MEDIO] Snapshot histórico incompleto en `detalle_factura`:**
   - `DetalleFactura` guarda `precioUnitario` y `subtotal`, pero depende de `JOIN` hacia `Producto` para obtener nombre, tono y marca. Si se cambia el nombre o el tono de un producto después de vendido, las facturas históricas cambian retrospectivamente.
7. **[BAJO] Sin trazabilidad temporal (`created_at` / `updated_at`) en tablas maestras:**
   - `Usuario`, `Marca`, `Categoria` y `Producto` carecen de marcas de tiempo de creación y última modificación para auditoría de inventario.

---

## 8. Auditoría de Accesibilidad (WCAG 2.1 / 2.2 AA)

1. **[ALTO] Contraste de color por debajo del mínimo WCAG AA (`4.5:1`):**
   - Cálculo exacto sobre los tokens definidos en [theme.css](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/styles/theme.css#L28-L44):
     - `--color-text-subtle` (`#8E737F`) documentado en comentario como `4.5:1`, en realidad alcanza **`4.28:1`** sobre `#FFFFFF`, **`3.94:1`** sobre `--color-canvas` (`#FAF4F6`) y **`3.78:1`** sobre `--color-rose-subtle` (`#FAEEF2`). Afecta textos pequeños (`0.72rem`–`0.78rem`) en placeholders, referencias `#ID`, fechas de abonos, marcas de tiempo y pie del login.
     - `--color-accent-gold` (`#A66B38`) alcanza **`4.39:1`** sobre `#FFFFFF` y **`3.97:1`** sobre `--color-accent-gold-light` (`#FAF2EB`), fallando en badges `Abono parcial` (`0.72rem`) y selector de modalidad en `QuickSaleModal`.
2. **[ALTO] Modales y Drawer sin cierre con `Escape`, sin Focus Trap ni retorno de foco:**
   - Solo `Sidebar.tsx` escucha la tecla `Escape`. Ninguno de los 6 modales (`ProductModal`, `QuickSaleModal`, `InvoiceDetailModal`, `BrandManagementModal`, `CategoryManagementModal`, `DeleteConfirmModal`) ni `LowStockDrawer` intercepta `Escape`, atrapa el tabulador dentro del diálogo (`role="dialog"` / `aria-modal="true"`) ni devuelve el foco al botón que lo abrió.
3. **[ALTO] Botones de solo icono sin nombre accesible (`aria-label`):**
   - Los botones de cierre (`<X />`) en todos los modales, los botones de limpiar búsqueda/fecha (`<X />` en `ProductToolbar`, `InvoiceHistoryView`, `MonthlySalesView`), y los botones de acción en tabla/grilla (`<Edit2 />`, `<Trash2 />`, `<Minus />`, `<Plus />` en `ProductTable` y `ProductGrid`) solo usan el atributo `title`, el cual es ignorado en pantallas táctiles y muchos lectores de pantalla.
4. **[MEDIO] Campos de formulario sin etiqueta `<label>` o `aria-label` asociado:**
   - `QuickSaleModal.tsx`: `<select>` de producto (`línea 363`) e `<input type="number">` de cantidad (`línea 408`) en cada línea de venta.
   - `InvoiceHistoryView.tsx`: `<input type="date">` (`línea 412`).
   - `MonthlySalesView.tsx`: campo de búsqueda (`línea 654`) y selector de estado (`línea 683`).
   - `InvoiceDetailModal.tsx`: `<label>` en formulario de abonos (`líneas 735, 752, 771`) no están vinculados con `htmlFor`/`id` a sus inputs/selects.
   - `LowStockDrawer.tsx`: input numérico de reabastecimiento personalizado (`línea 238`).
5. **[MEDIO] Jerarquía de encabezados (`<h1>`–`<h4>`) inconsistente:**
   - Dentro del panel autenticado, el único `<h1>` reside dentro del `<aside>` de marca en [Sidebar.tsx](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/src/components/Sidebar.tsx#L79), mientras que los encabezados de sección en `DesktopTopBar`, `InvoiceHistoryView`, `MonthlySalesView`, `BrandManagementView` y `CategoryManagementView` usan `<h2>` (y `InventoryStatusBar` no posee encabezado).
6. **[MEDIO] Áreas táctiles pequeñas en controles rápidos:**
   - `.stock-stepper-btn` mide `1.5rem × 1.5rem` (`24px × 24px`), al límite mínimo de WCAG 2.2 (2.5.8) e incómodo para pantallas táctiles (donde se recomienda `44px × 44px`).
7. **[BAJO] Sin soporte para `@media (prefers-reduced-motion: reduce)`:**
   - Animaciones continuas (`pulse` en `TableSkeleton`, `spin` en recarga) y transiciones de modales no respetan la preferencia de movimiento reducido del sistema operativo.

---

## 9. Auditoría SEO

> **Contexto:** Dunamis Makeup es una aplicación interna de gestión (inventario y POS) protegida por sesión. No obstante, su portada (`LoginScreen` en `/`) y los rewrites de [vercel.json](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/vercel.json) están expuestos públicamente en la web, por lo que aplican criterios tanto de **protección contra indexación no deseada** como de **metadatos básicos y compartición**.

1. **[ALTO] Falta de definición explícita de estrategia de indexación (`robots.txt` / meta `robots`):**
   - No existe `frontend/public/robots.txt` ni `<meta name="robots" content="noindex, nofollow">` en [index.html](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/index.html). Si el dominio en Vercel es público, buscadores pueden indexar la pantalla de login y URLs arbitrarias capturadas por el rewrite `/(.*) -> /index.html`.
2. **[MEDIO] Metadatos esenciales ausentes en [index.html](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/index.html#L1-L16):**
   - Faltan `<meta name="description">`, `<meta name="theme-color" content="#944960">`, `<link rel="canonical">`, y etiquetas Open Graph (`og:title`, `og:description`, `og:image`, `og:type`) / Twitter Card para previsualizaciones limpias al compartir el enlace por WhatsApp o redes.
3. **[MEDIO] Activos de icono huérfanos / favicon con emoji inline:**
   - [index.html](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/index.html#L5) usa un `data:image/svg+xml` con el emoji `💄` mientras existen [favicon.svg](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/public/favicon.svg) (9.5 KB) e [icons.svg](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/frontend/public/icons.svg) (5 KB) sin referenciar en el proyecto.
4. **[BAJO] Título de documento estático y ausencia de enrutamiento real:**
   - `<title>Dunamis Makeup — Gestión de Inventario</title>` nunca se actualiza según la pestaña activa (`activeTab`), y el uso exclusivo de estado React sin rutas reales impide enlaces profundos (*deep linking*) y títulos semánticos diferenciados.
5. **[BAJO] Sin `<noscript>` informativo:**
   - Si un crawler o navegador sin JavaScript accede a `/`, `<div id="root"></div>` queda completamente vacío sin mensaje alternativo.

---

## 10. Plan de Remediación Priorizado (Hoja de Ruta Sugerida)

| Prioridad | Área | Acción recomendada |
|---|---|---|
| **P0 (Inmediato)** | QA / Funcional | Corregir `demoStore.test.ts:307` (`inv.detalles![0].productoId ?? inv.detalles![0].producto?.id`) y añadir consolidación de productos repetidos en `demoStore.createInvoice`. |
| **P0 (Inmediato)** | QA / Funcional | Arreglar filtro de fecha en `InvoiceHistoryView.tsx` (`!inv.fecha?.startsWith(dateFilter)`) y excluir `inv.anulada` en métricas y tabla de `MonthlySalesView.tsx`. |
| **P0 (Inmediato)** | QA / Spec 009 | Exponer `productoTono` y `marcaNombre` (o proyección mínima) en `DetalleFacturaResponse` y `demoData.ts` para que `InvoiceDetailModal` y `pdfGenerator.ts` muestren el tono y la marca vendidos. |
| **P1 (Corto plazo)** | Seguridad / DB | Agregar `@Lock(LockModeType.PESSIMISTIC_WRITE)` o `@Version` en `Producto` y `Factura`; eliminar la cookie manual `JSESSIONID` en `AuthController`, configurar `server.servlet.session.timeout=120m`, `server.forward-headers-strategy=framework`, y limpiar `XSRF-TOKEN` en logout. |
| **P1 (Corto plazo)** | UI / Código | Definir en `theme.css` las clases faltantes (`.badge-generic`, `.badge-status`, `.badge-inactive`, `.btn-outline`, `.alert-error`, `.sr-only`, `--color-parchment`, `--color-surface-subtle`, `--color-success`), corregir `MonthlySalesView` a `.form-input`/`.form-select` y añadir `@media print`. |
| **P1 (Corto plazo)** | Accesibilidad | Ajustar `--color-text-subtle` (ej. `#6B4F5B` o `#735663` >= 4.5:1) y `--color-accent-gold` (oscurecer para >= 4.5:1), añadir `Escape`/focus-trap en modales y `aria-label` en botones de solo icono e inputs sin label. |
| **P2 (Mediano plazo)** | Rendimiento | Aplicar `React.lazy()` a vistas/modales, cargar `pdfGenerator.ts` con `import()` dinámico, optimizar `logo-dunamis.webp`, evitar recargar los 6 endpoints tras ajustes unitarios de stock y resolver N+1 en `FacturaRepository` con `@EntityGraph` + paginación. |
| **P2 (Mediano plazo)** | Base de Datos / DevOps | Introducir Flyway para migraciones versionadas, migrar campos monetarios a `BigDecimal`/`NUMERIC(12,2)`, crear índices sobre FKs y columnas de filtro, añadir usuario no-root y tests en `Dockerfile`. |
| **P3 (Evolutivo)** | Código / SEO / Tests | Eliminar `Header.tsx` muerto, unificar `*Modal`/`*View` de Marcas y Categorías, añadir `robots.txt` (`noindex` si es privado) y metadatos en `index.html`, y agregar tests frontend con Vitest/RTL para `api.ts` y `LoginScreen.tsx`. |
