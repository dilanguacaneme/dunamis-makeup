package com.dunamis.makeup.config;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Limitador de tasa en memoria para intentos fallidos de inicio de sesión por clave IP|usuario.
 */
@Component
public class LoginRateLimiter {

    private final int maxAttempts;
    private final long windowSeconds;
    private final Clock clock;
    private final ConcurrentHashMap<String, AttemptWindow> attempts = new ConcurrentHashMap<>();

    @Autowired
    public LoginRateLimiter(
            @Value("${app.security.login-rate-limit.max-attempts:10}") int maxAttempts,
            @Value("${app.security.login-rate-limit.window-seconds:300}") long windowSeconds) {
        this(maxAttempts, windowSeconds, Clock.systemUTC());
    }

    public LoginRateLimiter(int maxAttempts, long windowSeconds, Clock clock) {
        this.maxAttempts = Math.max(1, maxAttempts);
        this.windowSeconds = Math.max(1L, windowSeconds);
        this.clock = Objects.requireNonNull(clock, "clock es obligatorio");
    }

    /**
     * Resuelve la IP del cliente priorizando el primer valor de X-Forwarded-For sobre getRemoteAddr().
     */
    public String resolveClientIp(HttpServletRequest request) {
        if (request == null) {
            return "unknown";
        }
        String forwardedFor = request.getHeader("X-Forwarded-For");
        if (forwardedFor != null && !forwardedFor.isBlank()) {
            String firstIp = forwardedFor.split(",")[0].trim();
            if (!firstIp.isEmpty()) {
                return firstIp;
            }
        }
        String remoteAddr = request.getRemoteAddr();
        return (remoteAddr != null && !remoteAddr.isBlank()) ? remoteAddr.trim() : "unknown";
    }

    /**
     * Retorna los segundos restantes de bloqueo (> 0) si el umbral fue alcanzado, o 0 si puede intentar.
     */
    public long getRetryAfterSeconds(String clientIp, String username) {
        String key = buildKey(clientIp, username);
        AttemptWindow window = attempts.get(key);
        if (window == null) {
            return 0L;
        }
        Instant now = clock.instant();
        if (!now.isBefore(window.windowEnd())) {
            attempts.remove(key, window);
            return 0L;
        }
        if (window.failures() < maxAttempts) {
            return 0L;
        }
        long remainingMillis = Duration.between(now, window.windowEnd()).toMillis();
        return Math.max(1L, (remainingMillis + 999L) / 1000L);
    }

    /**
     * Registra un intento de autenticación fallido y limpia ventanas expiradas.
     */
    public void recordFailure(String clientIp, String username) {
        Instant now = clock.instant();
        pruneExpired(now);
        String key = buildKey(clientIp, username);
        attempts.compute(key, (k, existing) -> {
            if (existing == null || !now.isBefore(existing.windowEnd())) {
                return new AttemptWindow(1, now.plusSeconds(windowSeconds));
            }
            return new AttemptWindow(existing.failures() + 1, existing.windowEnd());
        });
    }

    /**
     * Reinicia el contador asociado tras una autenticación exitosa.
     */
    public void reset(String clientIp, String username) {
        attempts.remove(buildKey(clientIp, username));
    }

    /**
     * Limpia todo el estado acumulado en memoria (útil para aislamiento entre pruebas).
     */
    public void clear() {
        attempts.clear();
    }

    private void pruneExpired(Instant now) {
        attempts.entrySet().removeIf(entry -> !now.isBefore(entry.getValue().windowEnd()));
    }

    private String buildKey(String clientIp, String username) {
        String normalizedIp = (clientIp == null || clientIp.isBlank()) ? "unknown" : clientIp.trim();
        String normalizedUser = (username == null || username.isBlank())
                ? ""
                : username.trim().toLowerCase(Locale.ROOT);
        return normalizedIp + "|" + normalizedUser;
    }

    private record AttemptWindow(int failures, Instant windowEnd) {
    }
}
