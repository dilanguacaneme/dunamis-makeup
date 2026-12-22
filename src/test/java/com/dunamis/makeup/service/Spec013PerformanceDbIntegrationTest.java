package com.dunamis.makeup.service;

import com.dunamis.makeup.dto.factura.CrearDetalleFacturaRequest;
import com.dunamis.makeup.dto.factura.CrearFacturaRequest;
import com.dunamis.makeup.dto.factura.FacturaResponse;
import com.dunamis.makeup.dto.producto.ActualizarProductoRequest;
import com.dunamis.makeup.entity.*;
import com.dunamis.makeup.repository.*;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@DisplayName("Pruebas de Integración Spec 013 - Flyway, Snapshot Histórico y Paginación")
class Spec013PerformanceDbIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private FacturaService facturaService;

    @Autowired
    private ProductoService productoService;

    @Autowired
    private FacturaRepository facturaRepository;

    @Autowired
    private ProductoRepository productoRepository;

    @Autowired
    private MarcaRepository marcaRepository;

    @Autowired
    private CategoriaRepository categoriaRepository;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private final List<Long> createdFacturaIds = new ArrayList<>();
    private final List<Long> createdProductoIds = new ArrayList<>();
    private final List<Long> createdMarcaIds = new ArrayList<>();
    private final List<Long> createdCategoriaIds = new ArrayList<>();

    private static final String VENDEDOR_USER = "vendedor_spec013";

    @BeforeEach
    void setUpUser() {
        if (usuarioRepository.findByNombreUsuarioIgnoreCase(VENDEDOR_USER).isEmpty()) {
            Usuario vendedor = new Usuario(
                    VENDEDOR_USER,
                    "Vendedora Spec 013",
                    passwordEncoder.encode("Spec013Pass123*")
            );
            vendedor.setRol(RolUsuario.VENDEDOR);
            vendedor.setActivo(true);
            usuarioRepository.save(vendedor);
        }
    }

    @AfterEach
    void tearDown() {
        for (Long facturaId : createdFacturaIds) {
            facturaRepository.findById(facturaId).ifPresent(facturaRepository::delete);
        }
        createdFacturaIds.clear();

        for (Long productoId : createdProductoIds) {
            productoRepository.findById(productoId).ifPresent(productoRepository::delete);
        }
        createdProductoIds.clear();

        for (Long marcaId : createdMarcaIds) {
            marcaRepository.findById(marcaId).ifPresent(marcaRepository::delete);
        }
        createdMarcaIds.clear();

        for (Long categoriaId : createdCategoriaIds) {
            categoriaRepository.findById(categoriaId).ifPresent(categoriaRepository::delete);
        }
        createdCategoriaIds.clear();
    }

    private MockHttpSession login(String username, String password) throws Exception {
        MvcResult csrfResult = mockMvc.perform(get("/api/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn();
        Cookie csrf = csrfResult.getResponse().getCookie("XSRF-TOKEN");
        assertNotNull(csrf);

        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .cookie(csrf)
                        .header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk())
                .andReturn();

        return (MockHttpSession) loginResult.getRequest().getSession();
    }

    private Producto crearProductoTest(String nombre, String tono, boolean activo, Marca marca, Categoria categoria) {
        Producto p = new Producto();
        p.setNombre(nombre);
        p.setPrecio(30000.0);
        p.setCantidad(10);
        p.setTotalProducto(300000.0);
        p.setActivo(activo);
        p.setTono(tono);
        p.setMarca(marca);
        p.setCategoria(categoria);
        Producto saved = productoRepository.save(p);
        createdProductoIds.add(saved.getId());
        return saved;
    }

    @Test
    @DisplayName("RF-001/RF-002: Flyway ejecutó migraciones V1 y V2 con validación Hibernate y columnas de auditoría/snapshot")
    void debeAplicarMigracionesFlywayV1YV2ConValidacionHibernate() {
        List<Map<String, Object>> history = jdbcTemplate.queryForList(
                "SELECT version, success FROM flyway_schema_history WHERE version IN ('1', '2') ORDER BY version ASC");

        assertEquals(2, history.size(), "Deben existir exactamente las migraciones Flyway V1 y V2");
        assertEquals("1", history.get(0).get("VERSION") != null ? history.get(0).get("VERSION") : history.get(0).get("version"));
        assertEquals(Boolean.TRUE, history.get(0).get("SUCCESS") != null ? history.get(0).get("SUCCESS") : history.get(0).get("success"));
        assertEquals("2", history.get(1).get("VERSION") != null ? history.get(1).get("VERSION") : history.get(1).get("version"));
        assertEquals(Boolean.TRUE, history.get(1).get("SUCCESS") != null ? history.get(1).get("SUCCESS") : history.get(1).get("success"));
    }

    @Test
    @DisplayName("RF-003/RF-004: DetalleFactura preserva snapshot histórico inmutable tras modificar Producto")
    void debePreservarSnapshotHistoricoDeDetalleAlModificarProducto() throws Exception {
        Marca marcaOriginal = marcaRepository.save(new Marca("Marca Original Spec013"));
        createdMarcaIds.add(marcaOriginal.getId());

        Marca marcaNueva = marcaRepository.save(new Marca("Marca Nueva Spec013"));
        createdMarcaIds.add(marcaNueva.getId());

        Categoria categoria = categoriaRepository.save(new Categoria("Cat Snapshot Spec013"));
        createdCategoriaIds.add(categoria.getId());

        Producto producto = crearProductoTest("Sérum Original Spec013", "4", true, marcaOriginal, categoria);
        assertNotNull(producto.getCreatedAt(), "createdAt debe poblarse en @PrePersist (RF-004)");
        assertNotNull(producto.getUpdatedAt(), "updatedAt debe poblarse en @PrePersist (RF-004)");

        CrearFacturaRequest req = new CrearFacturaRequest(
                "Clienta Snapshot Spec013",
                "3001112233",
                List.of(new CrearDetalleFacturaRequest(producto.getId(), 2)),
                EstadoPagoFactura.PAGADA,
                null,
                MedioPago.EFECTIVO,
                null
        );

        FacturaResponse emitida = facturaService.crearFactura(req, "maryuri");
        createdFacturaIds.add(emitida.id());

        // Mutar el producto después de emitir la factura
        productoService.actualizarProducto(
                producto.getId(),
                new ActualizarProductoRequest("Sérum Renombrado", 45000.0, 20, categoria.getId(), null, marcaNueva.getId(), true, "9")
        );

        // El snapshot en la factura histórica debe permanecer inmutable
        FacturaResponse consultada = facturaService.buscarFacturaResponse(emitida.id(), true, "maryuri");
        assertEquals(1, consultada.detalles().size());
        assertEquals("Sérum Original Spec013", consultada.detalles().get(0).productoNombre());
        assertEquals("4", consultada.detalles().get(0).productoTono());
        assertEquals("Marca Original Spec013", consultada.detalles().get(0).marcaNombre());

        MockHttpSession adminSession = login("maryuri", "TestMaryuri123*");
        mockMvc.perform(get("/factura/obtener-factura-por-id/" + emitida.id())
                        .session(adminSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.detalles[0].productoNombre", is("Sérum Original Spec013")))
                .andExpect(jsonPath("$.detalles[0].productoTono", is("4")))
                .andExpect(jsonPath("$.detalles[0].marcaNombre", is("Marca Original Spec013")));
    }

    @Test
    @DisplayName("RF-006: Endpoints GET /producto/paginado y GET /factura/paginado respetan PageResponse y RBAC")
    void debePaginarProductosYFacturasRespetandoRbac() throws Exception {
        Marca marca = marcaRepository.save(new Marca("Marca Paginacion Spec013"));
        createdMarcaIds.add(marca.getId());

        Categoria categoria = categoriaRepository.save(new Categoria("Cat Paginacion Spec013"));
        createdCategoriaIds.add(categoria.getId());

        Producto p1 = crearProductoTest("Prod Pag 1 Spec013", "1", true, marca, categoria);
        Producto p2 = crearProductoTest("Prod Pag 2 Spec013", "2", true, marca, categoria);
        crearProductoTest("Prod Pag 3 Spec013", "3", true, marca, categoria);
        crearProductoTest("Prod Inactivo Spec013", "4", false, marca, categoria);

        FacturaResponse fVendedor = facturaService.crearFactura(
                new CrearFacturaRequest("Cliente Vendedor Pag", null, List.of(new CrearDetalleFacturaRequest(p1.getId(), 1)),
                        EstadoPagoFactura.PAGADA, null, MedioPago.EFECTIVO, null),
                VENDEDOR_USER
        );
        createdFacturaIds.add(fVendedor.id());

        FacturaResponse fAdmin = facturaService.crearFactura(
                new CrearFacturaRequest("Cliente Admin Pag", null, List.of(new CrearDetalleFacturaRequest(p2.getId(), 1)),
                        EstadoPagoFactura.PAGADA, null, MedioPago.NEQUI, null),
                "maryuri"
        );
        createdFacturaIds.add(fAdmin.id());

        MockHttpSession vendedorSession = login(VENDEDOR_USER, "Spec013Pass123*");
        MockHttpSession adminSession = login("maryuri", "TestMaryuri123*");

        // 1. /producto/paginado devuelve PageResponse válido con límite de página
        mockMvc.perform(get("/producto/paginado?page=0&size=2")
                        .session(vendedorSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.page", is(0)))
                .andExpect(jsonPath("$.size", is(2)))
                .andExpect(jsonPath("$.totalElements", greaterThanOrEqualTo(3)))
                .andExpect(jsonPath("$.totalPages", greaterThanOrEqualTo(2)))
                .andExpect(jsonPath("$.hasNext", is(true)))
                .andExpect(jsonPath("$.hasPrevious", is(false)));

        // 2. incluirInactivos=true en /producto/paginado restringido a ADMIN
        mockMvc.perform(get("/producto/paginado?page=0&size=5&incluirInactivos=true")
                        .session(vendedorSession))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error", is("FORBIDDEN")));

        mockMvc.perform(get("/producto/paginado?page=0&size=50&incluirInactivos=true")
                        .session(adminSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].nombre", hasItem("Prod Inactivo Spec013")));

        // 3. /factura/paginado segrega facturas por rol
        mockMvc.perform(get("/factura/paginado?page=0&size=10")
                        .session(vendedorSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(greaterThanOrEqualTo(1))))
                .andExpect(jsonPath("$.items[*].vendedorUsuario", everyItem(equalToIgnoringCase(VENDEDOR_USER))));

        mockMvc.perform(get("/factura/paginado?page=0&size=20")
                        .session(adminSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id", hasItems(fVendedor.id().intValue(), fAdmin.id().intValue())));
    }
}
