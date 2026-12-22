package com.dunamis.makeup.service;

import com.dunamis.makeup.entity.Categoria;
import com.dunamis.makeup.entity.Producto;
import com.dunamis.makeup.repository.CategoriaRepository;
import com.dunamis.makeup.repository.ProductoRepository;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

/**
 * Sembrador inicial idempotente para categorías cosméticas base (Spec 008, RF-015, RF-018).
 */
@Component
@Order(1)
public class CategoriasIniciales implements ApplicationRunner {

    private final CategoriaRepository categoriaRepository;
    private final ProductoRepository productoRepository;

    public CategoriasIniciales(CategoriaRepository categoriaRepository, ProductoRepository productoRepository) {
        this.categoriaRepository = categoriaRepository;
        this.productoRepository = productoRepository;
    }

    @Override
    public void run(ApplicationArguments args) {
        List.of("Rostro", "Ojos", "Labios", "Cejas", "Cuidado Facial", "Accesorios").forEach(nombre ->
                categoriaRepository.findByNombreIgnoreCase(nombre)
                        .orElseGet(() -> categoriaRepository.save(new Categoria(nombre))));

        Categoria defaultCat = categoriaRepository.findByNombreIgnoreCase("Rostro").orElse(null);
        List<Producto> pendientes = productoRepository.findProductosConDatosPendientes();
        if (pendientes == null || pendientes.isEmpty()) {
            return;
        }

        List<Producto> actualizados = new ArrayList<>();
        for (Producto producto : pendientes) {
            boolean modificado = false;
            if (defaultCat != null && producto.getCategoria() == null) {
                producto.setCategoria(defaultCat);
                modificado = true;
            }
            if (producto.getTono() == null || producto.getTono().isBlank()) {
                producto.setTono("NO_APLICA");
                modificado = true;
            }
            if (modificado) {
                actualizados.add(producto);
            }
        }
        if (!actualizados.isEmpty()) {
            productoRepository.saveAll(actualizados);
        }
    }
}
