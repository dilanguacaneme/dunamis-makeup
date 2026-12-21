package com.dunamis.makeup.controller;

import com.dunamis.makeup.config.LoginRateLimiter;
import com.dunamis.makeup.dto.auth.CsrfResponse;
import com.dunamis.makeup.dto.auth.LoginRequest;
import com.dunamis.makeup.dto.auth.UsuarioResponse;
import com.dunamis.makeup.dto.common.ErrorResponse;
import com.dunamis.makeup.entity.Usuario;
import com.dunamis.makeup.repository.UsuarioRepository;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UsuarioRepository usuarioRepository;
    private final AuthenticationManager authenticationManager;
    private final LoginRateLimiter loginRateLimiter;
    private final SecurityContextRepository securityContextRepository = new HttpSessionSecurityContextRepository();

    public AuthController(
            UsuarioRepository usuarioRepository,
            AuthenticationManager authenticationManager,
            LoginRateLimiter loginRateLimiter) {
        this.usuarioRepository = usuarioRepository;
        this.authenticationManager = authenticationManager;
        this.loginRateLimiter = loginRateLimiter;
    }

    @GetMapping("/csrf")
    public CsrfResponse csrf() {
        return new CsrfResponse(true);
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {

        String normalizedUsername = request.username().trim().toLowerCase(Locale.ROOT);
        String clientIp = loginRateLimiter.resolveClientIp(httpRequest);

        long retryAfterSeconds = loginRateLimiter.getRetryAfterSeconds(clientIp, normalizedUsername);
        if (retryAfterSeconds > 0) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfterSeconds))
                    .body(ErrorResponse.of(
                            "TOO_MANY_REQUESTS",
                            "Demasiados intentos fallidos de inicio de sesión. Intente nuevamente en unos minutos"));
        }

        Authentication auth;
        try {
            auth = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(normalizedUsername, request.password())
            );
        } catch (AuthenticationException ex) {
            loginRateLimiter.recordFailure(clientIp, normalizedUsername);
            throw ex;
        }

        loginRateLimiter.reset(clientIp, normalizedUsername);

        HttpSession session = httpRequest.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        httpRequest.getSession(true);

        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(auth);
        SecurityContextHolder.setContext(context);
        securityContextRepository.saveContext(context, httpRequest, httpResponse);

        return ResponseEntity.ok(Map.of("authenticated", true));
    }

    @GetMapping("/me")
    public UsuarioResponse currentUser(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }

        Usuario usuario = usuarioRepository.findByNombreUsuarioIgnoreCase(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        String role = usuario.getRol() == null ? "VENDEDOR" : usuario.getRol().name();
        return new UsuarioResponse(usuario.getNombreUsuario(), usuario.getNombreCompleto(), role);
    }

    @PostMapping("/logout")
    public ResponseEntity<Map<String, Boolean>> logout(HttpServletRequest request, HttpServletResponse response) {
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        SecurityContextHolder.clearContext();

        Cookie jsessionCookie = new Cookie("JSESSIONID", "");
        jsessionCookie.setPath("/");
        jsessionCookie.setMaxAge(0);
        jsessionCookie.setHttpOnly(true);
        response.addCookie(jsessionCookie);

        Cookie xsrfCookie = new Cookie("XSRF-TOKEN", "");
        xsrfCookie.setPath("/");
        xsrfCookie.setMaxAge(0);
        xsrfCookie.setHttpOnly(false);
        response.addCookie(xsrfCookie);

        return ResponseEntity.ok(Map.of("authenticated", false));
    }
}
