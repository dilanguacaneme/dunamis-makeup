package com.dunamis.makeup.service;

import com.dunamis.makeup.dto.factura.AbonoResponse;
import com.dunamis.makeup.dto.factura.CrearDetalleFacturaRequest;
import com.dunamis.makeup.dto.factura.CrearFacturaRequest;
import com.dunamis.makeup.dto.factura.FacturaResponse;
import com.dunamis.makeup.dto.factura.RegistrarAbonoRequest;
import com.dunamis.makeup.entity.AbonoFactura;
import com.dunamis.makeup.entity.Categoria;
import com.dunamis.makeup.entity.EstadoPagoFactura;
import com.dunamis.makeup.entity.Factura;
import com.dunamis.makeup.entity.Marca;
import com.dunamis.makeup.entity.MedioPago;
import com.dunamis.makeup.entity.Producto;
import com.dunamis.makeup.entity.RolUsuario;
import com.dunamis.makeup.entity.Usuario;
import com.dunamis.makeup.exception.ProductoInsuficienteException;
import com.dunamis.makeup.exception.ReglaNegocioException;
import com.dunamis.makeup.repository.AbonoFacturaRepository;
import com.dunamis.makeup.repository.CategoriaRepository;
import com.dunamis.makeup.repository.FacturaRepository;
import com.dunamis.makeup.repository.MarcaRepository;
import com.dunamis.makeup.repository.ProductoRepository;
import com.dunamis.makeup.repository.UsuarioRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@DisplayName("Pruebas de Concurrencia Real Multi-Hilo (Spec 011 - RF-007, RF-008, RF-009)")
class ConcurrencyIntegrationTest {

    @Autowired
    private FacturaService facturaService;

    @Autowired
    private ProductoRepository productoRepository;

    @Autowired
    private MarcaRepository marcaRepository;

    @Autowired
    private CategoriaRepository categoriaRepository;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private FacturaRepository facturaRepository;

    @Autowired
    private AbonoFacturaRepository abonoFacturaRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private final List<Long> facturasCreadasIds = new ArrayList<>();
    private final List<Long> productosCreadosIds = new ArrayList<>();
    private final List<Long> usuariosCreadosIds = new ArrayList<>();

    @AfterEach
    void limpiarDatosDePrueba() {
        for (Long facturaId : facturasCreadasIds) {
            facturaRepository.findById(facturaId).ifPresent(facturaRepository::delete);
        }
        facturasCreadasIds.clear();

        for (Long productoId : productosCreadosIds) {
            productoRepository.findById(productoId).ifPresent(productoRepository::delete);
        }
        productosCreadosIds.clear();

        for (Long usuarioId : usuariosCreadosIds) {
            usuarioRepository.findById(usuarioId).ifPresent(usuarioRepository::delete);
        }
        usuariosCreadosIds.clear();
    }

    private Usuario crearUsuarioUnico(String prefijo, RolUsuario rol) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        Usuario usuario = new Usuario(
                prefijo + "_" + suffix,
                "Usuario Concurrencia " + suffix,
                passwordEncoder.encode("ClaveSegura123*")
        );
        usuario.setRol(rol);
        usuario.setActivo(true);
        Usuario guardado = usuarioRepository.save(usuario);
        usuariosCreadosIds.add(guardado.getId());
        return guardado;
    }

    private Producto crearProductoUnico(double precio, int cantidad) {
        Marca marca = marcaRepository.findByNombreIgnoreCase("MarcaConcurrencia")
                .orElseGet(() -> marcaRepository.save(new Marca("MarcaConcurrencia")));
        Categoria categoria = categoriaRepository.findByNombreIgnoreCase("CatConcurrencia")
                .orElseGet(() -> categoriaRepository.save(new Categoria("CatConcurrencia")));

        Producto producto = new Producto();
        producto.setNombre("Producto Concurrencia " + UUID.randomUUID().toString().substring(0, 8));
        producto.setPrecio(precio);
        producto.setCantidad(cantidad);
        producto.setTotalProducto(precio * cantidad);
        producto.setMarca(marca);
        producto.setCategoria(categoria);
        producto.setActivo(true);
        producto.setTono("NO_APLICA");

        Producto guardado = productoRepository.save(producto);
        productosCreadosIds.add(guardado.getId());
        return guardado;
    }

    @Test
    @DisplayName("Dos ventas concurrentes sobre la última unidad permiten exactamente una y evitan stock negativo")
    void crearFacturaConcurrenteSobreUltimaUnidadEvitaStockNegativo() throws Exception {
        Usuario vendedor = crearUsuarioUnico("vendedor_conc", RolUsuario.VENDEDOR);
        Producto producto = crearProductoUnico(30000.0, 1);
        String clienteUnico = "Cliente Concurrencia " + UUID.randomUUID().toString().substring(0, 8);

        CrearFacturaRequest request = new CrearFacturaRequest(
                clienteUnico,
                "3001112233",
                List.of(new CrearDetalleFacturaRequest(producto.getId(), 1)),
                EstadoPagoFactura.PAGADA,
                null,
                MedioPago.EFECTIVO,
                "Compra concurrente"
        );

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch readyLatch = new CountDownLatch(2);
        CountDownLatch startLatch = new CountDownLatch(1);

        try {
            Callable<FacturaResponse> tarea = () -> {
                readyLatch.countDown();
                assertTrue(startLatch.await(10, TimeUnit.SECONDS), "Timeout esperando señal de inicio");
                return facturaService.crearFactura(request, vendedor.getNombreUsuario());
            };

            Future<FacturaResponse> future1 = executor.submit(tarea);
            Future<FacturaResponse> future2 = executor.submit(tarea);

            assertTrue(readyLatch.await(10, TimeUnit.SECONDS), "Los hilos no estuvieron listos a tiempo");
            startLatch.countDown();

            List<FacturaResponse> exitos = new ArrayList<>();
            List<Throwable> fallos = new ArrayList<>();

            for (Future<FacturaResponse> future : List.of(future1, future2)) {
                try {
                    FacturaResponse response = future.get(15, TimeUnit.SECONDS);
                    exitos.add(response);
                    facturasCreadasIds.add(response.id());
                } catch (ExecutionException ex) {
                    fallos.add(ex.getCause());
                }
            }

            assertEquals(1, exitos.size(), "Exactamente una venta concurrente debe tener éxito");
            assertEquals(1, fallos.size(), "Exactamente una venta concurrente debe fallar");

            Throwable error = fallos.get(0);
            assertTrue(
                    error instanceof ProductoInsuficienteException
                            || error instanceof PessimisticLockingFailureException
                            || error instanceof CannotAcquireLockException,
                    "Se esperaba ProductoInsuficienteException o conflicto de bloqueo, pero ocurrió: "
                            + error.getClass().getName() + " - " + error.getMessage()
            );

            Producto productoActualizado = productoRepository.findById(producto.getId()).orElseThrow();
            assertEquals(0, productoActualizado.getCantidad(), "El stock final debe ser 0 y nunca negativo");

            List<Factura> facturasVendedor = facturaRepository
                    .findByVendedorUsuarioIgnoreCaseOrderByFechaDescIdDesc(vendedor.getNombreUsuario());
            assertEquals(1, facturasVendedor.size(), "Solo debe quedar una factura creada para el producto/cliente");
            assertEquals(clienteUnico, facturasVendedor.get(0).getCliente());
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    @DisplayName("Dos abonos concurrentes por el saldo total permiten exactamente uno y evitan sobrepago")
    void registrarAbonoConcurrentePorSaldoTotalEvitaSobrepago() throws Exception {
        Usuario vendedor = crearUsuarioUnico("vendedor_abono", RolUsuario.VENDEDOR);
        Producto producto = crearProductoUnico(50000.0, 1);

        CrearFacturaRequest crearRequest = new CrearFacturaRequest(
                "Cliente Abono Concurrente " + UUID.randomUUID().toString().substring(0, 8),
                "3004445566",
                List.of(new CrearDetalleFacturaRequest(producto.getId(), 1)),
                EstadoPagoFactura.PENDIENTE,
                null,
                null,
                null
        );

        FacturaResponse facturaCreada = facturaService.crearFactura(crearRequest, vendedor.getNombreUsuario());
        Long facturaId = facturaCreada.id();
        facturasCreadasIds.add(facturaId);

        assertEquals(EstadoPagoFactura.PENDIENTE, facturaCreada.estadoPago());
        assertEquals(50000.0, facturaCreada.saldoPendiente(), 0.001);

        RegistrarAbonoRequest abonoRequest = new RegistrarAbonoRequest(
                50000.0,
                MedioPago.TRANSFERENCIA,
                "Abono total concurrente"
        );

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch readyLatch = new CountDownLatch(2);
        CountDownLatch startLatch = new CountDownLatch(1);

        try {
            Callable<AbonoResponse> tarea = () -> {
                readyLatch.countDown();
                assertTrue(startLatch.await(10, TimeUnit.SECONDS), "Timeout esperando señal de inicio");
                return facturaService.registrarAbono(facturaId, abonoRequest, vendedor.getNombreUsuario(), true);
            };

            Future<AbonoResponse> future1 = executor.submit(tarea);
            Future<AbonoResponse> future2 = executor.submit(tarea);

            assertTrue(readyLatch.await(10, TimeUnit.SECONDS), "Los hilos no estuvieron listos a tiempo");
            startLatch.countDown();

            List<AbonoResponse> exitos = new ArrayList<>();
            List<Throwable> fallos = new ArrayList<>();

            for (Future<AbonoResponse> future : List.of(future1, future2)) {
                try {
                    exitos.add(future.get(15, TimeUnit.SECONDS));
                } catch (ExecutionException ex) {
                    fallos.add(ex.getCause());
                }
            }

            assertEquals(1, exitos.size(), "Exactamente un abono concurrente debe registrarse con éxito");
            assertEquals(1, fallos.size(), "Exactamente un abono concurrente debe fallar");

            Throwable error = fallos.get(0);
            assertTrue(
                    error instanceof ReglaNegocioException
                            || error instanceof PessimisticLockingFailureException
                            || error instanceof CannotAcquireLockException,
                    "Se esperaba ReglaNegocioException o conflicto de bloqueo, pero ocurrió: "
                            + error.getClass().getName() + " - " + error.getMessage()
            );

            Factura facturaActualizada = facturaRepository.findById(facturaId).orElseThrow();
            assertEquals(0.0, facturaActualizada.getSaldoPendiente(), 0.001, "El saldo pendiente debe quedar en 0.0");
            assertEquals(EstadoPagoFactura.PAGADA, facturaActualizada.getEstadoPago(), "El estado debe pasar a PAGADA");
            assertEquals(50000.0, facturaActualizada.getValorAbonado(), 0.001, "El valor abonado debe ser exactamente 50000.0");

            List<AbonoFactura> abonos = abonoFacturaRepository.findByFacturaIdOrderByFechaAscIdAsc(facturaId);
            assertEquals(1, abonos.size(), "La factura debe tener exactamente 1 registro de abono (cero sobrepago)");
        } finally {
            executor.shutdownNow();
        }
    }
}
