# Especificación 011: Endurecimiento de Seguridad, Sesiones y Concurrencia

## 1. Propósito y Contexto
- **QUÉ:** Cerrar las brechas de seguridad, ciclo de sesión, control de acceso y concurrencia transaccional identificadas en la auditoría integral ([auditoria-integral-dunamis-makeup.md](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/docs/auditoria-integral-dunamis-makeup.md)) y planificadas en el roadmap ([roadmap-specs-auditoria.md](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/docs/roadmap-specs-auditoria.md)):
  1. Eliminar la construcción manual redundante de la cookie `JSESSIONID` en `AuthController.login`, limpiar explícitamente `XSRF-TOKEN` (`MaxAge=0`) en `AuthController.logout`, configurar expiración de sesión de `120m` y activar soporte para cabeceras de proxy inverso (`server.forward-headers-strategy=framework`).
  2. Activar seguridad basada en anotaciones de método (`@EnableMethodSecurity`) en `SecurityConfig.java` y restringir `GET /producto/total-inventario` exclusivamente al rol `ADMIN`, adaptando la interfaz React (`App.tsx` e `InventoryStatusBar.tsx`) para usuarios `VENDEDOR`.
  3. Proteger las operaciones transaccionales de facturación, anulación, abonos y actualización/borrado de productos contra condiciones de carrera (*race conditions*) y *deadlocks* mediante bloqueo pesimista ordenado (`@Lock(LockModeType.PESSIMISTIC_WRITE)`) y manejo de conflictos de bloqueo en `GlobalExceptionHandler.java`.
  4. Implementar limitación de tasa (*rate limiting*) en memoria (sin nuevas dependencias externas) para `POST /api/auth/login` frente a fuerza bruta, retornar HTTP `429 Too Many Requests` en formato `ErrorResponse`, configurar cabeceras HTTP de seguridad (`Content-Security-Policy`, `Permissions-Policy`, `Referrer-Policy`) en backend y `frontend/vercel.json`, endurecer `Dockerfile` (usuario no-root, `HEALTHCHECK` y ejecución de pruebas en build), y alinear la documentación de contratos en `README.md`.
- **POR QUÉ:** Aunque la base OWASP es sólida (BCrypt factor 12, CSRF y JSON errors), actualmente existen riesgos de sobreescritura de atributos `Secure`/`SameSite` en `JSESSIONID`, condiciones de carrera de stock negativo o sobrepago bajo peticiones concurrentes, ausencia de `@EnableMethodSecurity` pese al uso de `@PreAuthorize`, falta de rate limiting en login, exposición de valuación financiera total a `VENDEDOR` y ejecución del contenedor Docker como `root` omitiendo pruebas.

---

## 2. Requisitos Funcionales (Sintaxis EARS)

### Ciclo de Sesión, Cookies y Proxy Inverso
- **RF-001 (Event-driven):** Cuando `AuthController.login` autentique exitosamente un usuario e invalide la sesión previa (`session.invalidate()`) creando una sesión nueva (`getSession(true)`), no deberá construir ni añadir manualmente un `Cookie("JSESSIONID", ...)`; la emisión de la cookie de sesión quedará delegada al contenedor servlet / Spring para respetar `server.servlet.session.cookie.http-only=true`, `server.servlet.session.cookie.same-site=lax` y el flag `Secure` cuando la petición llegue sobre HTTPS.
  - *Por qué:* Evita un segundo `Set-Cookie: JSESSIONID` redundante sin `SameSite`/`Secure` que degrade la postura de cookies en producción tras el proxy de Render/Vercel.

- **RF-002 (Event-driven):** Cuando un cliente invoque `POST /api/auth/logout`, además de invalidar la sesión y expirar `JSESSIONID` (`MaxAge=0`), el controlador deberá emitir la expiración explícita de `XSRF-TOKEN` (`Path=/`, `MaxAge=0`, `HttpOnly=false`) de forma idempotente incluso si no existía sesión activa.
  - *Por qué:* Cierra el requisito RF-010 de la Spec 001 garantizando la limpieza total de credenciales en el navegador al cerrar sesión.

- **RF-003 (Ubiquitous):** El archivo `src/main/resources/application.properties` deberá establecer `server.servlet.session.timeout=120m` y `server.forward-headers-strategy=framework`.
  - *Por qué:* Alinea la caducidad real de sesión con Spec 001 RF-008/RF-009 (120 minutos en lugar de 30m por defecto) y asegura que Tomcat/Spring reconozca `X-Forwarded-Proto: https` detrás de proxies inversos.

---

### Autorización RBAC en Profundidad y Mínimo Privilegio
- **RF-004 (Ubiquitous):** La clase `SecurityConfig.java` deberá declarar `@EnableMethodSecurity` para activar la evaluación efectiva de `@PreAuthorize` en controladores y servicios (como `FacturaController.anularFactura`).
  - *Por qué:* Convierte las anotaciones `@PreAuthorize` en controles de seguridad reales de defensa en profundidad y no en metadatos inoperantes.

- **RF-005 (State-driven):** Mientras un usuario autenticado cuente únicamente con el rol `VENDEDOR`, `SecurityConfig.java` deberá denegar con HTTP `403 Forbidden` (`ErrorResponse` `FORBIDDEN`) las peticiones a `GET /producto/total-inventario`, permitiendo su consulta exclusivamente a usuarios con rol `ADMIN`.
  - *Por qué:* Aplica el principio de menor privilegio sobre la valuación financiera consolidada del inventario y alinea la regla real con `README.md`.

- **RF-006 (State-driven):** Mientras la aplicación React (`App.tsx` e `InventoryStatusBar.tsx`) esté operada por un usuario con rol diferente a `ADMIN` (tanto en modo conectado como en modo demostración), `App.tsx` no deberá invocar `GET /producto/total-inventario` durante `loadData`, y `InventoryStatusBar.tsx` deberá ocultar la cifra monetaria total mostrando únicamente el resumen de referencias activas (`totalSKUs`).
  - *Por qué:* Evita errores HTTP `403` al cargar el panel de vendedor y mantiene coherencia de privilegios entre backend y UI.

---

### Concurrencia Transaccional y Prevención de Deadlocks
- **RF-007 (Event-driven):** Cuando `FacturaService.crearFactura` o `FacturaService.anularFactura` modifiquen existencias de productos, deberán adquirir bloqueos pesimistas de escritura (`@Lock(LockModeType.PESSIMISTIC_WRITE)` en `ProductoRepository.findByIdForUpdate`) ordenando los IDs de producto de forma ascendente antes de consultarlos; igualmente `ProductoService.actualizarProducto` y `ProductoService.borrarProductoPorId` deberán adquirir bloqueo de escritura sobre el producto.
  - *Por qué:* Serializa transacciones concurrentes evitando stock negativo o pérdida de actualizaciones (Principio 4) y previene *deadlocks* AB-BA entre ventas simultáneas con productos compartidos.

- **RF-008 (Event-driven):** Cuando `FacturaService.registrarAbono` o `FacturaService.anularFactura` consulten y muten una factura, deberán hacerlo adquiriendo bloqueo pesimista de escritura (`@Lock(LockModeType.PESSIMISTIC_WRITE)` en `FacturaRepository.findByIdForUpdate`) antes de validar estado (`anulada`, `saldoPendiente`, `estadoPago`).
  - *Por qué:* Impide que dos abonos concurrentes lean el mismo `saldoPendiente` y generen sobrepago o estados inconsistentes, o que una factura sea anulada dos veces restituyendo stock duplicado.

- **RF-009 (Unwanted behavior):** Si una operación transaccional falla en la capa de persistencia por contención de bloqueo (`PessimisticLockingFailureException`, `OptimisticLockingFailureException` o `CannotAcquireLockException`), `GlobalExceptionHandler.java` deberá capturar la excepción y responder con HTTP `409 Conflict` y un `ErrorResponse` JSON estructurado (`error: "CONFLICT"`).
  - *Por qué:* Garantiza respuestas JSON predecibles (Principio 11) sin exponer trazas internas ni responder `500` ante conflictos de concurrencia.

---

### Rate Limiting en Login, Cabeceras HTTP, Contenedor e Higiene Documental
- **RF-010 (Unwanted behavior):** Si desde una misma IP o combinación `(IP, usuario)` se acumulan intentos fallidos consecutivos de autenticación en `POST /api/auth/login` por encima del umbral configurado (`app.security.login-rate-limit.max-attempts`, por defecto `10`, dentro de `app.security.login-rate-limit.window-seconds`, por defecto `300`), el sistema deberá bloquear temporalmente los intentos subsecuentes respondiendo HTTP `429 Too Many Requests`, cabecera `Retry-After` y cuerpo JSON `ErrorResponse` (`error: "TOO_MANY_REQUESTS"`), sin invocar al `AuthenticationManager`; un login exitoso deberá reiniciar el contador asociado.
  - *Por qué:* Mitiga ataques de fuerza bruta y relleno de credenciales utilizando exclusivamente librerías estándar de Java (`ConcurrentHashMap` / `Clock`), cumpliendo el Principio 10 de no añadir dependencias sin aprobación.

- **RF-011 (Ubiquitous):** El backend (`SecurityConfig.java`) deberá emitir cabeceras de seguridad `Content-Security-Policy` restrictiva para API JSON (`default-src 'none'; frame-ancestors 'none'`), `Permissions-Policy` (`camera=(), microphone=(), geolocation=()`) y `Referrer-Policy` (`strict-origin-when-cross-origin`); a su vez, `frontend/vercel.json` deberá incluir cabeceras HTTP de seguridad para la SPA (`Content-Security-Policy` compatible con Google Fonts, estilos inline necesarios de React e iconos `data:`, `Permissions-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`).
  - *Por qué:* Refuerza la defensa en profundidad frente a XSS, clickjacking y abuso de APIs del navegador tanto en API como en hosting estático.

- **RF-012 (Ubiquitous):** El archivo `Dockerfile` deberá ejecutar la compilación con pruebas habilitadas (`mvn clean package` sin `-DskipTests`), crear y activar un usuario no privilegiado (`USER spring`) en la etapa runtime, y definir una instrucción `HEALTHCHECK` válida que verifique disponibilidad HTTP del servidor sin requerir paquetes externos no incluidos en `eclipse-temurin:17-jre-jammy`.
  - *Por qué:* Evita publicar imágenes sin validar tests y elimina la ejecución como `root` en contenedores productivos.

- **RF-013 (Ubiquitous):** El archivo `README.md` deberá reflejar con exactitud los paquetes reales (`config/` en Backend, `services/` en Frontend), el catálogo actual de specs (`Spec 001 a Spec 011`), el estado de pago `ABONO_PARCIAL`, el formato de error `ErrorResponse` (`{ error, message, timestamp, detalles }`) y las rutas/permisos vigentes (`POST /factura/{id}/anular`, `GET /producto/total-inventario` con rol `ADMIN`).
  - *Por qué:* Mantiene coherencia documental para auditorías técnicas y presentación profesional del repositorio.

---

## 3. Fuera de Alcance
Los siguientes elementos pertenecen a specs posteriores ([roadmap-specs-auditoria.md](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/docs/roadmap-specs-auditoria.md)) y quedan excluidos de la Spec 011:
1. Remodelación de `theme.css`, contrastes WCAG AA, *focus trap* en modales, `@media print` y limpieza de `Header.tsx` (`spec 012`).
2. Migración de esquema con Flyway, índices SQL, `BigDecimal`, `@EntityGraph`, paginación, `React.lazy`, `jspdf` dinámico y SEO (`spec 013`).
3. Incorporación de dependencias externas en `pom.xml` o `package.json` (como Bucket4j, Redis o librerías de terceros).
4. Bloqueo persistente de cuentas de usuario en base de datos o captcha.

---

## 4. Casos Límite y Compatibilidad (Brownfield y Tests)
1. **Pruebas `MockMvc` frente a cookies del contenedor (`AuthLoginIntegrationTest`):** En el contenedor mock de `MockMvc` no existe la válvula de Tomcat que añade automáticamente el header `Set-Cookie: JSESSIONID=...` al crear sesión. Por ello, al retirar la cookie manual `JSESSIONID` de `AuthController.login`, las pruebas de integración deberán verificar la rotación real de `HttpSession` en `MockMvc` y validar la emisión real de `Set-Cookie: JSESSIONID` con atributos `HttpOnly`/`SameSite` a través de un servidor embebido (`SpringBootTest.WebEnvironment.RANDOM_PORT` o verificación explícita sobre Tomcat embebido).
2. **Aislamiento del Rate Limiter entre pruebas automatizadas:** Dado que toda la suite `@SpringBootTest` comparte contexto Spring e IP `127.0.0.1` en `MockMvc`, el contador de intentos fallidos deberá contabilizar exclusivamente autenticaciones fallidas (o por clave combinada) y reiniciarse en inicios exitosos, evitando falsos positivos `429` en suites paralelas o posteriores como `ProductoIntegrationTest` o `FacturaIntegrationTest`; además, `RateLimitIntegrationTest` limpiará su estado al finalizar.
3. **Resolución de IP detrás de proxy:** `LoginRateLimiter` solo considerará el primer IP de `X-Forwarded-For` si viene presente, con fallback seguro a `request.getRemoteAddr()`.
4. **Compatibilidad con filas previas de BD:** El uso de `@Lock(LockModeType.PESSIMISTIC_WRITE)` no exige nuevas columnas ni valores por defecto en filas existentes de PostgreSQL (Principio 12), funcionando de manera transparente en PostgreSQL y H2 (`MODE=PostgreSQL`).

---

## 5. Criterios de Finalización (Definition of Done)
1. **Backend:**
   - `.\mvnw.cmd test` ejecuta y pasa el 100% de las pruebas existentes más nuevas pruebas automatizadas para:
     - Limpieza de `XSRF-TOKEN` (`MaxAge=0`) y `JSESSIONID` en logout, emisión de `JSESSIONID` por el contenedor servlet sin cookie manual duplicada y expiración de sesión configurada a `120m`.
     - Restricción `403 FORBIDDEN` para `VENDEDOR` en `GET /producto/total-inventario` y acceso `200 OK` para `ADMIN`.
     - Concurrencia real multi-hilo sobre `crearFactura` (impidiendo stock negativo ante compras simultáneas de la última unidad) y `registrarAbono` (impidiendo sobrepago ante abonos concurrentes).
     - Bloqueo HTTP `429 TOO_MANY_REQUESTS` tras superar el umbral de intentos fallidos en `POST /api/auth/login` y reseteo tras autenticación válida.
     - Presencia de cabeceras `Content-Security-Policy`, `Permissions-Policy` y `Referrer-Policy` en respuestas de seguridad.
2. **Frontend:**
   - `npm --prefix frontend run lint` reporta **0 errores y 0 advertencias**.
   - `npm --prefix frontend run build` compila limpio.
   - `npm --prefix frontend test` pasa el 100% de las pruebas (incluyendo verificación de `InventoryStatusBar` según rol si aplica).
3. **Infraestructura y Documentación:**
   - `Dockerfile` sin `-DskipTests`, con usuario no-root (`USER`) y `HEALTHCHECK` validado sintácticamente.
   - `frontend/vercel.json` válido como JSON con cabeceras de seguridad y rewrites intactos.
   - `README.md` alineado con las rutas y contratos reales.
