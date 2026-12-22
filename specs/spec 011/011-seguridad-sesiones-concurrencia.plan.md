# Plan de Implementación 011: Endurecimiento de Seguridad, Sesiones y Concurrencia

Este plan organiza los cambios en ondas compatibles con el harness multi-agente (`.agents/harness/`), manteniendo propiedad disjunta de archivos entre **Backend**, **Frontend** y **QA**.

---

## Fase 1 (Onda 1 - Backend): Sesiones, RBAC, Rate Limiting, Concurrencia y Dockerfile
**Archivos propiedad de Backend:**
- `src/main/resources/application.properties`
- `src/main/java/com/dunamis/makeup/config/SecurityConfig.java`
- `src/main/java/com/dunamis/makeup/config/LoginRateLimiter.java` *(nuevo)*
- `src/main/java/com/dunamis/makeup/controller/AuthController.java`
- `src/main/java/com/dunamis/makeup/controller/GlobalExceptionHandler.java`
- `src/main/java/com/dunamis/makeup/repository/ProductoRepository.java`
- `src/main/java/com/dunamis/makeup/repository/FacturaRepository.java`
- `src/main/java/com/dunamis/makeup/service/FacturaService.java`
- `src/main/java/com/dunamis/makeup/service/ProductoService.java`
- `src/test/resources/application.properties`
- `src/test/resources/application-test.properties`
- `src/test/java/com/dunamis/makeup/controller/AuthLoginIntegrationTest.java`
- `src/test/java/com/dunamis/makeup/controller/AuthCookieTomcatIntegrationTest.java` *(nuevo)*
- `src/test/java/com/dunamis/makeup/controller/ProductoRbacSecurityTest.java`
- `src/test/java/com/dunamis/makeup/service/ConcurrencyIntegrationTest.java` *(nuevo)*
- `Dockerfile`

### Acciones Técnicas
1. **Propiedades de Sesión y Proxy (`application.properties`):**
   - Agregar `server.servlet.session.timeout=120m` y `server.forward-headers-strategy=framework`.
   - Añadir parámetros configurables para el rate limiter de login:
     ```properties
     app.security.login-rate-limit.max-attempts=${LOGIN_RATE_LIMIT_MAX_ATTEMPTS:10}
     app.security.login-rate-limit.window-seconds=${LOGIN_RATE_LIMIT_WINDOW_SECONDS:300}
     ```
   - Replicar `server.servlet.session.timeout=120m` y los defaults en `src/test/resources/application*.properties`.
2. **Cookies en `AuthController.java` y Rate Limiter (`LoginRateLimiter.java`):**
   - Crear `@Component LoginRateLimiter` basado en `ConcurrentHashMap<String, AttemptWindow>` y `Clock` inyectable/configurable (`tryConsume` o `isBlocked` / `recordFailure` / `reset`, contando intentos fallidos por clave `clientIp + "|" + username` y limpieza de ventanas expiradas).
   - En `AuthController.login`:
     - Consultar `loginRateLimiter.getRetryAfterSeconds(clientIp, normalizedUsername)` antes de autenticar; si está bloqueado, retornar `429 Too Many Requests` con cabecera `Retry-After` y `ErrorResponse.of("TOO_MANY_REQUESTS", ...)`.
     - Si `authenticationManager.authenticate(...)` falla con `AuthenticationException`, llamar a `loginRateLimiter.recordFailure(...)` antes de relanzar la excepción para que `GlobalExceptionHandler` devuelva `401`.
     - Si autentica con éxito, llamar a `loginRateLimiter.reset(...)`.
     - Invalidar la sesión previa (`if (session != null) session.invalidate();`) y crear la nueva (`httpRequest.getSession(true)`), **sin** crear ni agregar manualmente `new Cookie("JSESSIONID", ...)`.
   - En `AuthController.logout`:
     - Además de limpiar `JSESSIONID` (`MaxAge=0`), emitir `Cookie xsrfCookie = new Cookie("XSRF-TOKEN", ""); xsrfCookie.setPath("/"); xsrfCookie.setMaxAge(0); xsrfCookie.setHttpOnly(false); response.addCookie(xsrfCookie);`.
3. **RBAC, `@EnableMethodSecurity` y Cabeceras (`SecurityConfig.java`):**
   - Añadir `@EnableMethodSecurity` a `SecurityConfig`.
   - Mover regla explícita `.requestMatchers(HttpMethod.GET, "/producto/total-inventario").hasRole("ADMIN")` **antes** de `.requestMatchers(HttpMethod.GET, "/producto", "/producto/**", ...)`.
   - Configurar `.headers(headers -> headers...)` con `Content-Security-Policy` (`default-src 'none'; frame-ancestors 'none'`), `Permissions-Policy` (`camera=(), microphone=(), geolocation=()`) y `Referrer-Policy` (`STRICT_ORIGIN_WHEN_CROSS_ORIGIN`).
4. **Concurrencia Pesimista y Manejo de Conflictos:**
   - En `ProductoRepository.java`: añadir `@Lock(LockModeType.PESSIMISTIC_WRITE)` sobre `@Query("SELECT p FROM Producto p WHERE p.id = :id") Optional<Producto> findByIdForUpdate(@Param("id") Long id);`.
   - En `FacturaRepository.java`: añadir `@Lock(LockModeType.PESSIMISTIC_WRITE)` sobre `@Query("SELECT f FROM Factura f WHERE f.id = :id") Optional<Factura> findByIdForUpdate(@Param("id") Long id);`.
   - En `FacturaService.java`:
     - En `crearFactura`: ordenar los IDs únicos de `cantidadesPorProducto` en `TreeSet<Long>` / lista ordenada ascendente y cargar cada producto con `productoRepository.findByIdForUpdate(productoId)` para evitar *race conditions* de stock negativo y *deadlocks*.
     - En `registrarAbono`: usar `facturaRepository.findByIdForUpdate(facturaId)` antes de validar permisos/estado/saldo y aplicar el abono.
     - En `anularFactura`: usar `facturaRepository.findByIdForUpdate(id)` y, al restituir existencias, ordenar los `productoId` ascendentemente y cargarlos con `productoRepository.findByIdForUpdate(productoId)`.
   - En `ProductoService.java`:
     - Usar `productoRepository.findByIdForUpdate(id)` en `actualizarProducto` (ambas variantes) y `borrarProductoPorId`.
   - En `GlobalExceptionHandler.java`:
     - Capturar `PessimisticLockingFailureException`, `OptimisticLockingFailureException` y `CannotAcquireLockException` (de `org.springframework.dao`) retornando `409 CONFLICT` con `ErrorResponse.of("CONFLICT", "La operación entró en conflicto con otra actualización simultánea. Por favor intente nuevamente")`.
5. **Endurecimiento de `Dockerfile`:**
   - Etapa build: retirar `-DskipTests` (`RUN mvn clean package`).
   - Etapa runtime (`eclipse-temurin:17-jre-jammy`): crear grupo/usuario no-root (`spring`), copiar `app.jar` con `--chown=spring:spring`, establecer `USER spring:spring`, añadir `HEALTHCHECK` usando `/dev/tcp` en `bash` sobre `/api/auth/csrf`.
6. **Pruebas Backend:**
   - Actualizar `AuthLoginIntegrationTest.java` (ajustar verificación de sesión rotada en `MockMvc` sin exigir cookie manual en mock servlet, validar `MaxAge=0` de `XSRF-TOKEN` en logout, validar cabeceras de seguridad y probar bloqueo `429` + reset al autenticar).
   - Crear `AuthCookieTomcatIntegrationTest.java` con `@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)` para verificar sobre Tomcat real que `POST /api/auth/login` emite exactamente una cookie `JSESSIONID` con `HttpOnly` y `SameSite=Lax`.
   - Añadir prueba en `ProductoRbacSecurityTest.java` verificando que `GET /producto/total-inventario` retorna `403 FORBIDDEN` para `VENDEDOR` y `200 OK` para `ADMIN`.
   - Crear `ConcurrencyIntegrationTest.java` con `ExecutorService` + `CountDownLatch` sobre `FacturaService` verificando: (a) 2 ventas concurrentes sobre la última unidad de stock dejan `cantidad == 0` y solo 1 factura creada (la otra falla con `ProductoInsuficienteException`), (b) 2 abonos concurrentes por el saldo restante total solo aprueban 1 y rechazan el segundo sin sobrepago.

---

## Fase 2 (Onda 1 - Frontend y Documentación): UI por Rol, Cabeceras Vercel y `README.md`
**Archivos propiedad de Frontend:**
- `frontend/src/App.tsx`
- `frontend/src/components/InventoryStatusBar.tsx`
- `frontend/src/components/__tests__/inventoryStatusBar.test.ts` *(nuevo)*
- `frontend/package.json` *(solo agregar el nuevo archivo al comando `"test"`, sin añadir dependencias)*
- `frontend/vercel.json`
- `README.md`

### Acciones Técnicas
1. **Alineación RBAC en Dashboard (`App.tsx` y `InventoryStatusBar.tsx`):**
   - En `App.tsx` (`loadData`): consultar `inventoryApi.getTotalInventory(currentDemoState)` únicamente cuando `activeUser.role === 'ADMIN'`; cuando sea `VENDEDOR`, retornar `Promise.resolve(0)` evitando llamadas que arrojen `403`.
   - En `InventoryStatusBar.tsx`: añadir prop opcional `showFinancialSummary?: boolean` (default `true` para retrocompatibilidad). Cuando `showFinancialSummary` sea `false` (para `VENDEDOR`), ocultar el bloque monetario `"Valoración total del inventario"` / valor en COP y mostrar un encabezado informativo equivalente (`"Estado del Catálogo"` / conteo de productos activos `totalSKUs`). Pasar `showFinancialSummary={user.role === 'ADMIN'}` desde `App.tsx`.
   - Crear prueba unitaria `frontend/src/components/__tests__/inventoryStatusBar.test.ts` usando `react-dom/server` (`renderToStaticMarkup`) para verificar visibilidad de la valoración COP en `ADMIN` vs ocultamiento en `VENDEDOR`, y registrarla en `frontend/package.json`.
2. **Cabeceras de Seguridad en `frontend/vercel.json`:**
   - Añadir bloque `"headers"` para `"source": "/(.*)"` conservando intactos todos los `"rewrites"`:
     - `Content-Security-Policy` compatible con SPA Vite + Google Fonts (`style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; script-src 'self'; connect-src 'self'; default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`)
     - `Permissions-Policy`: `camera=(), microphone=(), geolocation=()`
     - `Referrer-Policy`: `strict-origin-when-cross-origin`
     - `X-Content-Type-Options`: `nosniff`
     - `X-Frame-Options`: `DENY`
3. **Actualización Documental (`README.md`):**
   - Corregir árbol de arquitectura (`config/` en Backend, `services/` y `utils/` en Frontend, `specs/` hasta `Spec 011`).
   - Corregir estado de pago (`ABONO_PARCIAL` en lugar de `PAGADO_PARCIAL`), formato de errores (`ErrorResponse` en lugar de RFC 7807) y tabla de endpoints (`POST /factura/{id}/anular`, `GET /producto/total-inventario` con rol `Admin`).

---

## Fase 3 (Onda 2 - QA & Review): Verificación Integral y Gate Completo
1. Ejecutar `powershell -ExecutionPolicy Bypass -File .agents/harness/scripts/verify_gate.ps1 -Gate full` y verificar estado `APROBADO`.
2. Confirmar que el total de pruebas backend (existentes + concurrencia + Tomcat cookie + RBAC + rate limiting) y frontend (`lint`, `build`, `test`) pasan con **0 fallos y 0 pruebas omitidas**.
3. Revisar `git diff` contra `docs/constitution.md` y criterios de aceptación de Spec 011 antes de integrar en `developer`.
