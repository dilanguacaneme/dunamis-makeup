package com.dunamis.makeup.controller;

import com.dunamis.makeup.config.LoginRateLimiter;
import com.dunamis.makeup.entity.RolUsuario;
import com.dunamis.makeup.entity.Usuario;
import com.dunamis.makeup.repository.UsuarioRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@DisplayName("Pruebas de Integración - Login JSON, Sesión, Cabeceras, Rate Limit y Logout")
class AuthLoginIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private LoginRateLimiter loginRateLimiter;

    private Cookie obtainCsrfCookie() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn();
        return result.getResponse().getCookie("XSRF-TOKEN");
    }

    @BeforeEach
    void setUp() {
        loginRateLimiter.clear();

        // Asegurar que exista un usuario vendedor activo y uno inactivo para las pruebas
        if (usuarioRepository.findByNombreUsuarioIgnoreCase("vendedora").isEmpty()) {
            Usuario vendedor = new Usuario(
                    "vendedora",
                    "Laura Vendedora",
                    passwordEncoder.encode("VendedoraPass123*")
            );
            vendedor.setRol(RolUsuario.VENDEDOR);
            vendedor.setActivo(true);
            usuarioRepository.save(vendedor);
        }

        if (usuarioRepository.findByNombreUsuarioIgnoreCase("inactivo").isEmpty()) {
            Usuario inactivo = new Usuario(
                    "inactivo",
                    "Usuario Inactivo",
                    passwordEncoder.encode("InactivoPass123*")
            );
            inactivo.setRol(RolUsuario.VENDEDOR);
            inactivo.setActivo(false);
            usuarioRepository.save(inactivo);
        }
    }

    @AfterEach
    void tearDown() {
        loginRateLimiter.clear();
    }

    @Test
    @DisplayName("RF-003: Login JSON exitoso rota la sesión HTTP y responde authenticated=true")
    void testLoginJsonExitoso() throws Exception {
        Cookie csrf = obtainCsrfCookie();
        assertNotNull(csrf);
        MockHttpSession initialSession = new MockHttpSession();
        String initialSessionId = initialSession.getId();

        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .session(initialSession)
                        .cookie(csrf)
                        .header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"maryuri\",\"password\":\"TestMaryuri123*\"}"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.authenticated").value(true))
                .andReturn();

        MockHttpSession rotatedSession = (MockHttpSession) result.getRequest().getSession(false);
        assertNotNull(rotatedSession, "Debe existir una sesión activa tras autenticar con éxito");
        assertTrue(initialSession.isInvalid(), "La sesión previa debe invalidarse para prevenir session fixation");
        assertNotEquals(initialSessionId, rotatedSession.getId(), "La sesión autenticada debe rotar su identificador");
    }

    @Test
    @DisplayName("RF-004: Login con payload inválido o vacío retorna 400 Bad Request con ErrorResponse")
    void testLoginPayloadInvalidoRetorna400() throws Exception {
        Cookie csrf = obtainCsrfCookie();
        assertNotNull(csrf);

        mockMvc.perform(post("/api/auth/login")
                        .cookie(csrf)
                        .header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"   \",\"password\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.error").value("BAD_REQUEST"))
                .andExpect(jsonPath("$.message").value("Los datos de inicio de sesión son inválidos o están incompletos"))
                .andExpect(jsonPath("$.timestamp").isNumber());
    }

    @Test
    @DisplayName("RF-005: Login con credenciales incorrectas retorna 401 Unauthorized con ErrorResponse unificado")
    void testLoginCredencialesIncorrectasRetorna401() throws Exception {
        Cookie csrf = obtainCsrfCookie();
        assertNotNull(csrf);

        mockMvc.perform(post("/api/auth/login")
                        .cookie(csrf)
                        .header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"maryuri\",\"password\":\"ClaveEquivocada123*\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.error").value("UNAUTHORIZED"))
                .andExpect(jsonPath("$.message").value("Usuario o contraseña incorrectos"))
                .andExpect(jsonPath("$.timestamp").isNumber());
    }

    @Test
    @DisplayName("RF-006: Login con cuenta deshabilitada retorna 401 Unauthorized con mismo mensaje unificado")
    void testLoginUsuarioInactivoRetorna401() throws Exception {
        Cookie csrf = obtainCsrfCookie();
        assertNotNull(csrf);

        mockMvc.perform(post("/api/auth/login")
                        .cookie(csrf)
                        .header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"inactivo\",\"password\":\"InactivoPass123*\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.error").value("UNAUTHORIZED"))
                .andExpect(jsonPath("$.message").value("Usuario o contraseña incorrectos"))
                .andExpect(jsonPath("$.timestamp").isNumber());
    }

    @Test
    @DisplayName("RF-008: GET /api/auth/me con sesión activa retorna UsuarioResponse desacoplado")
    void testConsultaSesionMeConSesionActiva() throws Exception {
        Cookie csrf = obtainCsrfCookie();
        assertNotNull(csrf);

        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .cookie(csrf)
                        .header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"maryuri\",\"password\":\"TestMaryuri123*\"}"))
                .andExpect(status().isOk())
                .andReturn();

        MockHttpSession session = (MockHttpSession) loginResult.getRequest().getSession(false);
        assertNotNull(session, "Debe existir una sesión activa tras autenticar con éxito");

        mockMvc.perform(get("/api/auth/me")
                        .session(session))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.username").value("maryuri"))
                .andExpect(jsonPath("$.fullName").value("Maryuri Andrea Salazar"))
                .andExpect(jsonPath("$.role").value("ADMIN"));
    }

    @Test
    @DisplayName("RF-009: GET /api/auth/me sin sesión retorna 401 Unauthorized con ErrorResponse")
    void testConsultaSesionMeSinSesionRetorna401() throws Exception {
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.error").value("UNAUTHORIZED"))
                .andExpect(jsonPath("$.message").value("Se requiere iniciar sesión"))
                .andExpect(jsonPath("$.timestamp").isNumber());
    }

    @Test
    @DisplayName("RF-002 (Spec 011): POST /api/auth/logout expira JSESSIONID y XSRF-TOKEN con MaxAge=0 y es idempotente")
    void testLogoutIdempotente() throws Exception {
        Cookie csrf = obtainCsrfCookie();
        assertNotNull(csrf);

        // 1. Logout con sesión activa
        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .cookie(csrf)
                        .header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"maryuri\",\"password\":\"TestMaryuri123*\"}"))
                .andExpect(status().isOk())
                .andReturn();

        MockHttpSession session = (MockHttpSession) loginResult.getRequest().getSession(false);
        assertNotNull(session, "Debe existir una sesión activa antes de cerrar sesión");

        MvcResult logoutResult = mockMvc.perform(post("/api/auth/logout")
                        .session(session)
                        .cookie(csrf)
                        .header("X-XSRF-TOKEN", csrf.getValue()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(false))
                .andReturn();

        Cookie expiredJsession = logoutResult.getResponse().getCookie("JSESSIONID");
        Cookie expiredXsrf = logoutResult.getResponse().getCookie("XSRF-TOKEN");
        assertNotNull(expiredJsession, "Logout debe emitir cookie JSESSIONID para expirarla");
        assertEquals(0, expiredJsession.getMaxAge(), "JSESSIONID debe expirarse con MaxAge=0");
        assertNotNull(expiredXsrf, "Logout debe emitir cookie XSRF-TOKEN para expirarla");
        assertEquals(0, expiredXsrf.getMaxAge(), "XSRF-TOKEN debe expirarse con MaxAge=0");

        // 2. Logout sin sesión (idempotente - no debe fallar y debe limpiar cookies)
        MvcResult idempotentResult = mockMvc.perform(post("/api/auth/logout")
                        .cookie(csrf)
                        .header("X-XSRF-TOKEN", csrf.getValue()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(false))
                .andReturn();

        Cookie idempotentJsession = idempotentResult.getResponse().getCookie("JSESSIONID");
        Cookie idempotentXsrf = idempotentResult.getResponse().getCookie("XSRF-TOKEN");
        assertNotNull(idempotentJsession);
        assertEquals(0, idempotentJsession.getMaxAge());
        assertNotNull(idempotentXsrf);
        assertEquals(0, idempotentXsrf.getMaxAge());
    }

    @Test
    @DisplayName("RF-011 (Spec 011): Respuestas incluyen cabeceras CSP, Permissions-Policy y Referrer-Policy")
    void testCabecerasSeguridadEnRespuestas() throws Exception {
        mockMvc.perform(get("/api/auth/csrf"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'"))
                .andExpect(header().string("Permissions-Policy", "camera=(), microphone=(), geolocation=()"))
                .andExpect(header().string("Referrer-Policy", "strict-origin-when-cross-origin"));
    }

    @Test
    @DisplayName("RF-010 (Spec 011): Login bloquea con 429 TOO_MANY_REQUESTS tras 10 fallos consecutivos y resetea tras éxito")
    void testRateLimitLoginBloqueoYReseteo() throws Exception {
        Cookie csrf = obtainCsrfCookie();
        assertNotNull(csrf);
        String blockedIp = "198.51.100.10";

        // 10 intentos fallidos consecutivos desde misma IP/usuario -> 401
        for (int i = 0; i < 10; i++) {
            mockMvc.perform(post("/api/auth/login")
                            .header("X-Forwarded-For", blockedIp)
                            .cookie(csrf)
                            .header("X-XSRF-TOKEN", csrf.getValue())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"username\":\"maryuri\",\"password\":\"ClaveEquivocada123*\"}"))
                    .andExpect(status().isUnauthorized());
        }

        // Intento 11 (incluso con contraseña válida) debe responder 429 + Retry-After + ErrorResponse
        MvcResult blockedResult = mockMvc.perform(post("/api/auth/login")
                        .header("X-Forwarded-For", blockedIp)
                        .cookie(csrf)
                        .header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"maryuri\",\"password\":\"TestMaryuri123*\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.error").value("TOO_MANY_REQUESTS"))
                .andExpect(jsonPath("$.message").isNotEmpty())
                .andExpect(jsonPath("$.timestamp").isNumber())
                .andReturn();

        long retryAfter = Long.parseLong(blockedResult.getResponse().getHeader(HttpHeaders.RETRY_AFTER));
        assertTrue(retryAfter > 0, "Retry-After debe ser mayor a cero segundos");

        // Otra IP distinta no debe estar bloqueada
        mockMvc.perform(post("/api/auth/login")
                        .header("X-Forwarded-For", "198.51.100.11")
                        .cookie(csrf)
                        .header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"maryuri\",\"password\":\"TestMaryuri123*\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(true));

        // Verificar reseteo tras autenticación exitosa en otro usuario/IP
        String resetTestIp = "198.51.100.20";
        for (int i = 0; i < 9; i++) {
            mockMvc.perform(post("/api/auth/login")
                            .header("X-Forwarded-For", resetTestIp)
                            .cookie(csrf)
                            .header("X-XSRF-TOKEN", csrf.getValue())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"username\":\"vendedora\",\"password\":\"ClaveIncorrecta*\"}"))
                    .andExpect(status().isUnauthorized());
        }

        // Login exitoso reinicia el contador de fallos
        mockMvc.perform(post("/api/auth/login")
                        .header("X-Forwarded-For", resetTestIp)
                        .cookie(csrf)
                        .header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"vendedora\",\"password\":\"VendedoraPass123*\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(true));

        // Tras el reset, vuelve a disponer de los 10 intentos completos antes de recibir 429
        for (int i = 0; i < 10; i++) {
            mockMvc.perform(post("/api/auth/login")
                            .header("X-Forwarded-For", resetTestIp)
                            .cookie(csrf)
                            .header("X-XSRF-TOKEN", csrf.getValue())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"username\":\"vendedora\",\"password\":\"ClaveIncorrecta*\"}"))
                    .andExpect(status().isUnauthorized());
        }

        mockMvc.perform(post("/api/auth/login")
                        .header("X-Forwarded-For", resetTestIp)
                        .cookie(csrf)
                        .header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"vendedora\",\"password\":\"ClaveIncorrecta*\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.error").value("TOO_MANY_REQUESTS"));
    }
}
