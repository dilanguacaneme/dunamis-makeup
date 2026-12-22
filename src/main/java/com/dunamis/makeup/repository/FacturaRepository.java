package com.dunamis.makeup.repository;

import com.dunamis.makeup.entity.EstadoPagoFactura;
import com.dunamis.makeup.entity.Factura;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface FacturaRepository extends JpaRepository<Factura, Long> {

    @EntityGraph(attributePaths = {"detalles", "detalles.producto", "detalles.producto.marca", "detalles.producto.categoria"})
    List<Factura> findAllByOrderByFechaDescIdDesc();

    @EntityGraph(attributePaths = {"detalles", "detalles.producto", "detalles.producto.marca", "detalles.producto.categoria"})
    List<Factura> findByVendedorUsuarioIgnoreCaseOrderByFechaDescIdDesc(String vendedorUsuario);

    @Override
    @EntityGraph(attributePaths = {"detalles", "detalles.producto", "detalles.producto.marca", "detalles.producto.categoria"})
    Optional<Factura> findById(Long id);

    @EntityGraph(attributePaths = {"detalles", "detalles.producto", "detalles.producto.marca", "detalles.producto.categoria"})
    Optional<Factura> findByIdAndVendedorUsuarioIgnoreCase(Long id, String vendedorUsuario);

    @Query("SELECT f.id FROM Factura f ORDER BY f.fecha DESC, f.id DESC")
    Page<Long> findAllIds(Pageable pageable);

    @Query("SELECT f.id FROM Factura f WHERE LOWER(f.vendedorUsuario) = LOWER(:vendedorUsuario) ORDER BY f.fecha DESC, f.id DESC")
    Page<Long> findIdsByVendedorUsuarioIgnoreCase(@Param("vendedorUsuario") String vendedorUsuario, Pageable pageable);

    @EntityGraph(attributePaths = {"detalles", "detalles.producto", "detalles.producto.marca", "detalles.producto.categoria"})
    List<Factura> findByIdInOrderByFechaDescIdDesc(List<Long> ids);

    boolean existsByDetallesProductoId(Long productoId);

    List<Factura> findByEstadoPagoOrderByFechaDescIdDesc(EstadoPagoFactura estadoPago);
    List<Factura> findByAnuladaOrderByFechaDescIdDesc(Boolean anulada);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT f FROM Factura f WHERE f.id = :id")
    Optional<Factura> findByIdForUpdate(@Param("id") Long id);
}
