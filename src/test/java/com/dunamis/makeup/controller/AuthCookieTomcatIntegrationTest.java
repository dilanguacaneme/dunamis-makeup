package com.dunamis.makeup.controller;

import com.dunamis.makeup.config.LoginRateLimiter;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Locale;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@DisplayName("Pruebas de Integración en Tomcat Real - Cookies JSESSIONID y XSRF-TOKEN (RF-001, RF-002)")
class AuthCookieTomcatIntegrationTest {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    @LocalServerPort
    private int port;

    @Autowired
    private LoginRateLimiter loginRateLimiter;

    private final HttpClient httpClient = HttpClient.newHttpClient();

    @BeforeEach
    void setUp() {
        loginRateLimiter.clear();
    }

    @AfterEach
    void tearDown() {
        loginRateLimiter.clear();
    }

    @Test
    @DisplayName("RF-001 y RF-002 (Spec 011): Tomcat emite una única JSESSIONID HttpOnly/SameSite=Lax y logout expira ambas cookies")
    void testCicloCompletoCookiesEnTomcatReal() throws Exception {
        String baseUrl = "http://localhost:" + port;

        // 1. GET /api/auth/csrf retorna 200 y Set-Cookie con XSRF-TOKEN
        HttpRequest csrfRequest = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/auth/csrf"))
                .GET()
                .build();
        HttpResponse<String> csrfResponse = httpClient.send(csrfRequest, HttpResponse.BodyHandlers.ofString());
        assertEquals(200, csrfResponse.statusCode());

        List<String> xsrfHeaders = findSetCookieHeaders(csrfResponse, "XSRF-TOKEN");
        assertFalse(xsrfHeaders.isEmpty(), "GET /api/auth/csrf debe emitir Set-Cookie XSRF-TOKEN");
        String xsrfToken = extractCookieValue(xsrfHeaders.get(0), "XSRF-TOKEN");
        assertFalse(xsrfToken.isBlank(), "El valor de XSRF-TOKEN no debe estar vacío");

        // 2. POST /api/auth/login emite exactamente una cabecera Set-Cookie JSESSIONID con HttpOnly y SameSite=Lax
        HttpRequest loginRequest = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/auth/login"))
                .header("Content-Type", "application/json")
                .header("Cookie", "XSRF-TOKEN=" + xsrfToken)
                .header("X-XSRF-TOKEN", xsrfToken)
                .POST(HttpRequest.BodyPublishers.ofString("{\"username\":\"maryuri\",\"password\":\"TestMaryuri123*\"}"))
                .build();
        HttpResponse<String> loginResponse = httpClient.send(loginRequest, HttpResponse.BodyHandlers.ofString());
        assertEquals(200, loginResponse.statusCode());

        List<String> jsessionHeaders = findSetCookieHeaders(loginResponse, "JSESSIONID");
        assertEquals(1, jsessionHeaders.size(),
                "POST /api/auth/login debe emitir exactamente una cabecera Set-Cookie JSESSIONID");

        String jsessionHeader = jsessionHeaders.get(0);
        assertTrue(hasCookieAttribute(jsessionHeader, "HttpOnly"),
                "La cookie JSESSIONID debe incluir atributo HttpOnly: " + jsessionHeader);
        assertTrue(hasCookieAttribute(jsessionHeader, "SameSite=Lax"),
                "La cookie JSESSIONID debe incluir atributo SameSite=Lax: " + jsessionHeader);

        String jsessionId = extractCookieValue(jsessionHeader, "JSESSIONID");
        assertFalse(jsessionId.isBlank(), "El valor de JSESSIONID no debe estar vacío");

        // Si el login rotó XSRF-TOKEN, conservar el más reciente para el logout
        List<String> rotatedXsrfHeaders = findSetCookieHeaders(loginResponse, "XSRF-TOKEN");
        if (!rotatedXsrfHeaders.isEmpty()) {
            String rotatedToken = extractCookieValue(rotatedXsrfHeaders.get(0), "XSRF-TOKEN");
            if (!rotatedToken.isBlank()) {
                xsrfToken = rotatedToken;
            }
        }

        // 3. GET /api/auth/me enviando JSESSIONID retorna 200 con username: "maryuri"
        HttpRequest meRequest = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/auth/me"))
                .header("Cookie", "JSESSIONID=" + jsessionId)
                .GET()
                .build();
        HttpResponse<String> meResponse = httpClient.send(meRequest, HttpResponse.BodyHandlers.ofString());
        assertEquals(200, meResponse.statusCode());

        JsonNode meJson = OBJECT_MAPPER.readTree(meResponse.body());
        assertEquals("maryuri", meJson.get("username").asString());

        // 4. POST /api/auth/logout retorna 200 y expira tanto JSESSIONID como XSRF-TOKEN (Max-Age=0 / Expires 1970 en Tomcat)
        HttpRequest logoutRequest = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/auth/logout"))
                .header("Cookie", "JSESSIONID=" + jsessionId + "; XSRF-TOKEN=" + xsrfToken)
                .header("X-XSRF-TOKEN", xsrfToken)
                .POST(HttpRequest.BodyPublishers.noBody())
                .build();
        HttpResponse<String> logoutResponse = httpClient.send(logoutRequest, HttpResponse.BodyHandlers.ofString());
        assertEquals(200, logoutResponse.statusCode());

        List<String> logoutJsessionHeaders = findSetCookieHeaders(logoutResponse, "JSESSIONID");
        List<String> logoutXsrfHeaders = findSetCookieHeaders(logoutResponse, "XSRF-TOKEN");
        assertFalse(logoutJsessionHeaders.isEmpty(), "Logout debe emitir Set-Cookie JSESSIONID para expirarla");
        assertFalse(logoutXsrfHeaders.isEmpty(), "Logout debe emitir Set-Cookie XSRF-TOKEN para expirarla");

        assertTrue(logoutJsessionHeaders.stream().anyMatch(h -> isExpiredCookie(h, "JSESSIONID")),
                "JSESSIONID debe expirarse (Max-Age=0 o Expires en 1970) en logout: " + logoutJsessionHeaders);
        assertTrue(logoutXsrfHeaders.stream().anyMatch(h -> isExpiredCookie(h, "XSRF-TOKEN")),
                "XSRF-TOKEN debe expirarse (Max-Age=0 o Expires en 1970) en logout: " + logoutXsrfHeaders);

        // Verificar que la sesión quedó invalidada en el servidor
        HttpResponse<String> meAfterLogout = httpClient.send(meRequest, HttpResponse.BodyHandlers.ofString());
        assertEquals(401, meAfterLogout.statusCode());
    }

    private static boolean isExpiredCookie(String setCookieHeader, String cookieName) {
        if (!extractCookieValue(setCookieHeader, cookieName).isEmpty()) {
            return false;
        }
        String lower = setCookieHeader.toLowerCase(Locale.ROOT);
        return hasCookieAttribute(setCookieHeader, "Max-Age=0")
                || lower.contains("expires=thu, 01 jan 1970");
    }

    private static List<String> findSetCookieHeaders(HttpResponse<?> response, String cookieName) {
        String prefix = cookieName + "=";
        return response.headers().allValues("Set-Cookie").stream()
                .filter(header -> header.trim().startsWith(prefix))
                .toList();
    }

    private static String extractCookieValue(String setCookieHeader, String cookieName) {
        String prefix = cookieName + "=";
        String trimmed = setCookieHeader.trim();
        int semiIndex = trimmed.indexOf(';');
        String nameValue = semiIndex >= 0 ? trimmed.substring(0, semiIndex) : trimmed;
        return nameValue.startsWith(prefix) ? nameValue.substring(prefix.length()) : "";
    }

    private static boolean hasCookieAttribute(String setCookieHeader, String expectedAttribute) {
        String normalizedExpected = expectedAttribute.toLowerCase(Locale.ROOT);
        String[] parts = setCookieHeader.split(";");
        for (int i = 1; i < parts.length; i++) {
            if (parts[i].trim().toLowerCase(Locale.ROOT).equals(normalizedExpected)) {
                return true;
            }
        }
        return false;
    }
}
