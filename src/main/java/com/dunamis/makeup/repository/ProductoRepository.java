package com.dunamis.makeup.repository;

import com.dunamis.makeup.entity.Producto;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ProductoRepository extends JpaRepository<Producto, Long> {

    List<Producto> findByActivoTrueOrderByNombreAsc();

    List<Producto> findAllByOrderByNombreAsc();

    Page<Producto> findByActivoTrueOrderByNombreAsc(Pageable pageable);

    Page<Producto> findAllByOrderByNombreAsc(Pageable pageable);

    @Query("SELECT p FROM Producto p WHERE p.categoria IS NULL OR p.tono IS NULL OR TRIM(p.tono) = ''")
    List<Producto> findProductosConDatosPendientes();

    @Query("SELECT p FROM Producto p WHERE p.activo = true AND p.cantidad <= :umbral ORDER BY p.cantidad ASC")
    List<Producto> obtenerProductosPocoStock(@Param("umbral") Integer umbral);

    default List<Producto> obtenerProductosPocoStock() {
        return obtenerProductosPocoStock(0);
    }

    @Query("SELECT COALESCE(SUM(p.precio * p.cantidad), 0.0) FROM Producto p WHERE p.activo = true")
    Optional<Double> totalInventario();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Producto p WHERE p.id = :id")
    Optional<Producto> findByIdForUpdate(@Param("id") Long id);
}
