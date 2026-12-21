# Tareas de Implementación 011: Endurecimiento de Seguridad, Sesiones y Concurrencia

## Onda 1 — Backend (`Worker Backend`)
- [ ] Configurar `server.servlet.session.timeout=120m`, `server.forward-headers-strategy=framework` y parámetros de `login-rate-limit` en `src/main/resources/application.properties` y `src/test/resources/application*.properties`
- [ ] Crear `LoginRateLimiter.java` sin dependencias externas con ventana deslizante/fija configurable, bloqueo de intentos fallidos y reseteo al autenticar
- [ ] Actualizar `AuthController.java`: retirar cookie manual `JSESSIONID` en `login`, integrar `LoginRateLimiter` (`429 TOO_MANY_REQUESTS` + `Retry-After`) y limpiar explícitamente `XSRF-TOKEN` (`MaxAge=0`) en `logout`
- [ ] Actualizar `SecurityConfig.java`: activar `@EnableMethodSecurity`, restringir `GET /producto/total-inventario` a `ROLE_ADMIN` y añadir cabeceras `Content-Security-Policy`, `Permissions-Policy` y `Referrer-Policy`
- [ ] Añadir `@Lock(LockModeType.PESSIMISTIC_WRITE)` (`findByIdForUpdate`) en `ProductoRepository.java` y `FacturaRepository.java`
- [ ] Aplicar bloqueos ordenados ascendentemente por ID en `FacturaService.java` (`crearFactura`, `registrarAbono`, `anularFactura`) y bloqueo en `ProductoService.java` (`actualizarProducto`, `borrarProductoPorId`)
- [ ] Capturar excepciones de bloqueo/concurrencia (`PessimisticLockingFailureException`, `OptimisticLockingFailureException`, `CannotAcquireLockException`) como HTTP `409 CONFLICT` en `GlobalExceptionHandler.java`
- [ ] Endurecer `Dockerfile` (retirar `-DskipTests`, agregar usuario no-root `USER spring:spring` y `HEALTHCHECK`)
- [ ] Actualizar `AuthLoginIntegrationTest.java` y `ProductoRbacSecurityTest.java`, y crear `AuthCookieTomcatIntegrationTest.java` + `ConcurrencyIntegrationTest.java`
- [ ] Ejecutar `.\mvnw.cmd test` y confirmar 100% de pruebas en verde

## Onda 1 — Frontend y Documentación (`Worker Frontend`)
- [ ] Condicionar `getTotalInventory` en `frontend/src/App.tsx` exclusivamente a `role === 'ADMIN'` y ocultar valuación COP en `InventoryStatusBar.tsx` para `VENDEDOR`
- [ ] Crear `frontend/src/components/__tests__/inventoryStatusBar.test.ts` y registrarlo en `"test"` de `frontend/package.json` (sin añadir dependencias)
- [ ] Agregar cabeceras HTTP de seguridad (`Content-Security-Policy`, `Permissions-Policy`, `Referrer-Policy`, `X-Content-Type-Options`, `X-Frame-Options`) en `frontend/vercel.json`
- [ ] Alinear estructura, estados, errores y endpoints reales en `README.md`

## Onda 2 — QA y Review (`Worker QA`)
- [ ] Ejecutar `npm --prefix frontend run lint`, `npm --prefix frontend run build` y `npm --prefix frontend test` verificando 0 errores
- [ ] Ejecutar `powershell -ExecutionPolicy Bypass -File .agents/harness/scripts/verify_gate.ps1 -Gate full` y verificar estado `APROBADO`
- [ ] Validar cumplimiento de los 12 principios de `docs/constitution.md` y criterios de aceptación de la Spec 011
