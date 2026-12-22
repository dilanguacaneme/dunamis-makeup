package com.dunamis.makeup.dto.factura;

import com.dunamis.makeup.entity.*;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Pruebas Unitarias - DTOs de Facturación (RF-001, RF-002, RF-007, RF-014, RF-020)")
class FacturaDtoTest {

    private Validator validator;

    @BeforeEach
    void setUp() {
        ValidatorFactory factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @Nested
    @DisplayName("CrearFacturaRequest y CrearDetalleFacturaRequest (RF-001, RF-003, RF-007)")
    class CrearFacturaRequestTests {

        @Test
        @DisplayName("Debe validar exitosamente cuando los datos son completos y válidos")
        void testCrearFacturaValida() {
            CrearDetalleFacturaRequest detalle = new CrearDetalleFacturaRequest(10L, 2);
            CrearFacturaRequest request = new CrearFacturaRequest(
                    "María Camila Restrepo",
                    "3101234567",
                    List.of(detalle),
                    EstadoPagoFactura.PAGADA,
                    50000.0,
                    MedioPago.NEQUI,
                    "Pago por transferencia inmediata"
            );

            Set<ConstraintViolation<CrearFacturaRequest>> violations = validator.validate(request);
            assertTrue(violations.isEmpty(), "No debe haber violaciones para un request válido");
        }

        @Test
        @DisplayName("Debe rechazar cliente en blanco o nulo")
        void testRechazarClienteInvalido() {
            CrearDetalleFacturaRequest detalle = new CrearDetalleFacturaRequest(10L, 1);
            CrearFacturaRequest reqVacio = new CrearFacturaRequest(
                    "   ",
                    "3001234567",
                    List.of(detalle),
                    EstadoPagoFactura.PAGADA,
                    null,
                    null,
                    null
            );

            Set<ConstraintViolation<CrearFacturaRequest>> violations = validator.validate(reqVacio);
            assertFalse(violations.isEmpty());
            assertTrue(violations.stream().anyMatch(v -> v.getPropertyPath().toString().equals("cliente")));
        }

        @Test
        @DisplayName("Debe rechazar lista de detalles vacía o nula")
        void testRechazarDetallesVacios() {
            CrearFacturaRequest reqSinDetalles = new CrearFacturaRequest(
                    "Carlos Gómez",
                    null,
                    Collections.emptyList(),
                    null,
                    null,
                    null,
                    null
            );

            Set<ConstraintViolation<CrearFacturaRequest>> violations = validator.validate(reqSinDetalles);
            assertFalse(violations.isEmpty());
            assertTrue(violations.stream().anyMatch(v -> v.getPropertyPath().toString().equals("detalles")));
        }

        @Test
        @DisplayName("Debe rechazar detalle con productoId nulo o cantidad menor o igual a cero")
        void testRechazarDetalleInvalido() {
            CrearDetalleFacturaRequest detalleInvalido = new CrearDetalleFacturaRequest(null, 0);
            CrearFacturaRequest request = new CrearFacturaRequest(
                    "Laura Pérez",
                    null,
                    List.of(detalleInvalido),
                    null,
                    null,
                    null,
                    null
            );

            Set<ConstraintViolation<CrearFacturaRequest>> violations = validator.validate(request);
            assertFalse(violations.isEmpty());
            assertTrue(violations.stream().anyMatch(v -> v.getPropertyPath().toString().contains("detalles[0].productoId")));
            assertTrue(violations.stream().anyMatch(v -> v.getPropertyPath().toString().contains("detalles[0].cantidad")));
        }
    }

    @Nested
    @DisplayName("RegistrarAbonoRequest (RF-001, RF-014, RF-015)")
    class RegistrarAbonoRequestTests {

        @Test
        @DisplayName("Debe validar exitosamente con monto positivo y medio de pago válido")
        void testAbonoValido() {
            RegistrarAbonoRequest request = new RegistrarAbonoRequest(
                    25000.0,
                    MedioPago.EFECTIVO,
                    "Abono en caja 1"
            );

            Set<ConstraintViolation<RegistrarAbonoRequest>> violations = validator.validate(request);
            assertTrue(violations.isEmpty());
        }

        @Test
        @DisplayName("Debe rechazar abono con monto cero o negativo")
        void testRechazarMontoInvalido() {
            RegistrarAbonoRequest reqCero = new RegistrarAbonoRequest(0.0, MedioPago.DAVIPLATA, null);
            RegistrarAbonoRequest reqNegativo = new RegistrarAbonoRequest(-500.0, MedioPago.NEQUI, null);

            assertFalse(validator.validate(reqCero).isEmpty());
            assertFalse(validator.validate(reqNegativo).isEmpty());
        }

        @Test
        @DisplayName("Debe rechazar abono sin medio de pago especificado")
        void testRechazarMedioPagoNulo() {
            RegistrarAbonoRequest request = new RegistrarAbonoRequest(10000.0, null, null);
            Set<ConstraintViolation<RegistrarAbonoRequest>> violations = validator.validate(request);
            assertFalse(violations.isEmpty());
            assertTrue(violations.stream().anyMatch(v -> v.getPropertyPath().toString().equals("medioPago")));
        }
    }

    @Nested
    @DisplayName("FacturaResponse y Mapeo desde Entidad JPA (RF-001, RF-002, RF-020)")
    class FacturaResponseTests {

        @Test
        @DisplayName("Debe mapear correctamente desde una entidad Factura con detalles y abonos")
        void testFromEntityCompleto() {
            Marca marca = new Marca("Trendy");
            marca.setId(3L);

            Producto prod = new Producto();
            prod.setId(5L);
            prod.setNombre("Rubor Compacto");
            prod.setTono("02");
            prod.setMarca(marca);
            prod.setPrecio(20000.0);

            DetalleFactura detalle = new DetalleFactura();
            detalle.setId(101L);
            detalle.setProducto(prod);
            detalle.setPrecioUnitario(20000.0);
            detalle.setCantidad(2);
            detalle.setSubtotal(40000.0);

            Factura factura = new Factura();
            factura.setId(50L);
            factura.setCliente("Sofia Vergara");
            factura.setTelefonoCliente("3209876543");
            factura.setVendedorNombre("Maryuri Duque");
            factura.setVendedorUsuario("maryuri");
            factura.setFecha(LocalDateTime.of(2026, 10, 27, 10, 30, 0));
            factura.setTotal(40000.0);
            factura.setEstadoPago(EstadoPagoFactura.ABONO_PARCIAL);
            factura.setValorAbonado(15000.0);
            factura.setSaldoPendiente(25000.0);
            factura.setAnulada(false);
            factura.setDetalles(List.of(detalle));

            AbonoFactura abono = new AbonoFactura(factura, 15000.0, MedioPago.TRANSFERENCIA, "Anticipo", "maryuri");
            abono.setId(201L);
            abono.setFecha(LocalDateTime.of(2026, 10, 27, 10, 31, 0));
            factura.setAbonos(List.of(abono));

            FacturaResponse response = FacturaResponse.fromEntity(factura);

            assertEquals(50L, response.id());
            assertEquals("Sofia Vergara", response.cliente());
            assertEquals("3209876543", response.telefonoCliente());
            assertEquals("Maryuri Duque", response.vendedorNombre());
            assertEquals("maryuri", response.vendedorUsuario());
            assertEquals(LocalDateTime.of(2026, 10, 27, 10, 30, 0), response.fecha());
            assertEquals(40000.0, response.total());
            assertEquals(EstadoPagoFactura.ABONO_PARCIAL, response.estadoPago());
            assertEquals(15000.0, response.valorAbonado());
            assertEquals(25000.0, response.saldoPendiente());
            assertFalse(response.anulada());

            assertEquals(1, response.detalles().size());
            DetalleFacturaResponse dDto = response.detalles().get(0);
            assertEquals(101L, dDto.id());
            assertEquals(5L, dDto.productoId());
            assertEquals("Rubor Compacto", dDto.productoNombre());
            assertEquals("02", dDto.productoTono());
            assertEquals("Trendy", dDto.marcaNombre());
            assertEquals(20000.0, dDto.precioUnitario());
            assertEquals(2, dDto.cantidad());
            assertEquals(40000.0, dDto.subtotal());

            assertEquals(1, response.abonos().size());
            AbonoResponse aDto = response.abonos().get(0);
            assertEquals(201L, aDto.id());
            assertEquals(50L, aDto.facturaId());
            assertEquals(15000.0, aDto.monto());
            assertEquals(MedioPago.TRANSFERENCIA, aDto.medioPago());
            assertEquals("Anticipo", aDto.notas());
            assertEquals("maryuri", aDto.usuarioRegistro());
        }

        @Test
        @DisplayName("Debe manejar de forma retrocompatible una factura brownfield con campos nulos")
        void testFromEntityBrownfieldNullTolerance() {
            Factura factura = new Factura();
            factura.setId(60L);
            factura.setCliente("Cliente Antiguo");
            factura.setTotal(30000.0);
            // fecha, estadoPago, valorAbonado, saldoPendiente, anulada son null
            factura.asegurarValoresPorDefecto();

            FacturaResponse response = FacturaResponse.fromEntity(factura);

            assertEquals(60L, response.id());
            assertEquals("Cliente Antiguo", response.cliente());
            assertEquals(30000.0, response.total());
            assertEquals(EstadoPagoFactura.PAGADA, response.estadoPago());
            assertEquals(30000.0, response.valorAbonado());
            assertEquals(0.0, response.saldoPendiente());
            assertFalse(response.anulada());
            assertNotNull(response.fecha());
            assertTrue(response.detalles().isEmpty());
            assertTrue(response.abonos().isEmpty());
        }
    }

    @Nested
    @DisplayName("EstadoPagoFactura Deserialización y Tolerancia Dual (Spec 007 - RF-005)")
    class EstadoPagoFacturaDeserializationTests {

        @Test
        @DisplayName("Debe resolver PARCIAL y ABONO_PARCIAL hacia EstadoPagoFactura.ABONO_PARCIAL")
        void testMapeoParcial() {
            assertEquals(EstadoPagoFactura.ABONO_PARCIAL, EstadoPagoFactura.fromString("PARCIAL"));
            assertEquals(EstadoPagoFactura.ABONO_PARCIAL, EstadoPagoFactura.fromString("parcial"));
            assertEquals(EstadoPagoFactura.ABONO_PARCIAL, EstadoPagoFactura.fromString("ABONO_PARCIAL"));
            assertEquals(EstadoPagoFactura.ABONO_PARCIAL, EstadoPagoFactura.fromString("abono_parcial"));
        }

        @Test
        @DisplayName("Debe resolver PAGADA y PENDIENTE correctamente")
        void testMapeoPagadaYPendiente() {
            assertEquals(EstadoPagoFactura.PAGADA, EstadoPagoFactura.fromString("PAGADA"));
            assertEquals(EstadoPagoFactura.PAGADA, EstadoPagoFactura.fromString("pagada"));
            assertEquals(EstadoPagoFactura.PENDIENTE, EstadoPagoFactura.fromString("PENDIENTE"));
            assertEquals(EstadoPagoFactura.PENDIENTE, EstadoPagoFactura.fromString("pendiente"));
        }

        @Test
        @DisplayName("Debe predeterminar PAGADA ante valores nulos o vacíos")
        void testMapeoNuloOVacio() {
            assertEquals(EstadoPagoFactura.PAGADA, EstadoPagoFactura.fromString(null));
            assertEquals(EstadoPagoFactura.PAGADA, EstadoPagoFactura.fromString(""));
            assertEquals(EstadoPagoFactura.PAGADA, EstadoPagoFactura.fromString("   "));
        }

        @Test
        @DisplayName("Debe arrojar IllegalArgumentException ante valores no reconocidos")
        void testMapeoInvalido() {
            assertThrows(IllegalArgumentException.class, () -> EstadoPagoFactura.fromString("DESCONOCIDO"));
        }
    }

    @Nested
    @DisplayName("DetalleFacturaResponse - Tono, Marca y Tolerancia Defensiva (Spec 010 - RF-007)")
    class DetalleFacturaResponseTests {

        @Test
        @DisplayName("Debe mapear productoTono y marcaNombre cuando producto y marca están presentes")
        void testMapearTonoYMarca() {
            Marca marca = new Marca("Ruby Rose");
            marca.setId(7L);

            Producto producto = new Producto();
            producto.setId(15L);
            producto.setNombre("Base Líquida");
            producto.setTono("14");
            producto.setMarca(marca);
            producto.setPrecio(32000.0);

            DetalleFactura detalle = new DetalleFactura();
            detalle.setId(105L);
            detalle.setProducto(producto);
            detalle.setPrecioUnitario(32000.0);
            detalle.setCantidad(1);
            detalle.setSubtotal(32000.0);

            DetalleFacturaResponse dto = DetalleFacturaResponse.fromEntity(detalle);

            assertEquals(105L, dto.id());
            assertEquals(15L, dto.productoId());
            assertEquals("Base Líquida", dto.productoNombre());
            assertEquals("14", dto.productoTono());
            assertEquals("Ruby Rose", dto.marcaNombre());
        }

        @Test
        @DisplayName("Debe usar NO_APLICA y null cuando tono es nulo o en blanco y marca es null")
        void testFallbackTonoYMarcaNula() {
            Producto productoTonoNulo = new Producto();
            productoTonoNulo.setId(16L);
            productoTonoNulo.setNombre("Agua Micelar");
            productoTonoNulo.setTono(null);
            productoTonoNulo.setMarca(null);
            productoTonoNulo.setPrecio(22000.0);

            DetalleFactura detalleTonoNulo = new DetalleFactura();
            detalleTonoNulo.setId(106L);
            detalleTonoNulo.setProducto(productoTonoNulo);
            detalleTonoNulo.setPrecioUnitario(22000.0);
            detalleTonoNulo.setCantidad(2);
            detalleTonoNulo.setSubtotal(44000.0);

            DetalleFacturaResponse dtoNulo = DetalleFacturaResponse.fromEntity(detalleTonoNulo);
            assertEquals("NO_APLICA", dtoNulo.productoTono());
            assertNull(dtoNulo.marcaNombre());

            productoTonoNulo.setTono("   ");
            DetalleFacturaResponse dtoBlanco = DetalleFacturaResponse.fromEntity(detalleTonoNulo);
            assertEquals("NO_APLICA", dtoBlanco.productoTono());
            assertNull(dtoBlanco.marcaNombre());
        }

        @Test
        @DisplayName("Debe tolerar producto null sin lanzar NullPointerException")
        void testToleranciaDefensivaProductoNulo() {
            DetalleFactura detalle = new DetalleFactura();
            detalle.setId(107L);
            detalle.setProducto(null);
            detalle.setPrecioUnitario(18000.0);
            detalle.setCantidad(3);
            detalle.setSubtotal(54000.0);

            DetalleFacturaResponse dto = DetalleFacturaResponse.fromEntity(detalle);

            assertEquals(107L, dto.id());
            assertNull(dto.productoId());
            assertEquals("Producto Desconocido", dto.productoNombre());
            assertEquals("NO_APLICA", dto.productoTono());
            assertNull(dto.marcaNombre());
            assertEquals(18000.0, dto.precioUnitario());
            assertEquals(3, dto.cantidad());
            assertEquals(54000.0, dto.subtotal());
        }

        @Test
        @DisplayName("Debe priorizar snapshot histórico en DetalleFactura frente a cambios posteriores en Producto (Spec 013 - RF-003)")
        void testPriorizaSnapshotHistoricoSobreProductoActual() {
            Marca marcaActual = new Marca("Marca Actual");
            Producto productoActual = new Producto();
            productoActual.setId(44L);
            productoActual.setNombre("Nombre Editado");
            productoActual.setTono("99");
            productoActual.setMarca(marcaActual);
            productoActual.setPrecio(40000.0);

            DetalleFactura detalle = new DetalleFactura();
            detalle.setId(301L);
            detalle.setProducto(productoActual);
            detalle.setProductoNombre("Labial Velvet Original");
            detalle.setProductoTono("05");
            detalle.setMarcaNombre("Marca Original");
            detalle.setPrecioUnitario(35000.0);
            detalle.setCantidad(1);
            detalle.setSubtotal(35000.0);

            DetalleFacturaResponse dto = DetalleFacturaResponse.fromEntity(detalle);

            assertEquals("Labial Velvet Original", dto.productoNombre());
            assertEquals("05", dto.productoTono());
            assertEquals("Marca Original", dto.marcaNombre());
        }

        @Test
        @DisplayName("Debe aplicar fallback brownfield a Producto cuando el snapshot histórico está nulo o en blanco (Spec 013 - RF-003)")
        void testFallbackBrownfieldCuandoSnapshotEsBlanco() {
            Marca marca = new Marca("Vogue");
            Producto producto = new Producto();
            producto.setId(45L);
            producto.setNombre("Polvo Suelto");
            producto.setTono("2");
            producto.setMarca(marca);

            DetalleFactura detalle = new DetalleFactura();
            detalle.setId(302L);
            detalle.setProducto(producto);
            detalle.setProductoNombre("   ");
            detalle.setProductoTono("  ");
            detalle.setMarcaNombre("");
            detalle.setPrecioUnitario(28000.0);
            detalle.setCantidad(2);
            detalle.setSubtotal(56000.0);

            DetalleFacturaResponse dto = DetalleFacturaResponse.fromEntity(detalle);

            assertEquals("Polvo Suelto", dto.productoNombre());
            assertEquals("2", dto.productoTono());
            assertEquals("Vogue", dto.marcaNombre());
        }

        @Test
        @DisplayName("Debe mantener constructor de compatibilidad de 6 parámetros con defaults")
        void testConstructorCompatibilidadSeisParametros() {
            DetalleFacturaResponse dto = new DetalleFacturaResponse(
                    201L,
                    30L,
                    "Corrector Líquido",
                    25000.0,
                    2,
                    50000.0
            );

            assertEquals(201L, dto.id());
            assertEquals(30L, dto.productoId());
            assertEquals("Corrector Líquido", dto.productoNombre());
            assertEquals("NO_APLICA", dto.productoTono());
            assertNull(dto.marcaNombre());
            assertEquals(25000.0, dto.precioUnitario());
            assertEquals(2, dto.cantidad());
            assertEquals(50000.0, dto.subtotal());
        }
    }
}
