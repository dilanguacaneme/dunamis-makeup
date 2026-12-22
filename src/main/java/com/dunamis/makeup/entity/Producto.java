package com.dunamis.makeup.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.DecimalMin;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@AllArgsConstructor
@NoArgsConstructor
@Getter
@Setter
public class Producto {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotNull(message = "El nombre del producto no puede estar vacio")
    private String nombre;

    @NotNull(message = "El precio del producto no puede estar vacio")
    @DecimalMin(value = "0.0", message = "El precio no puede ser negativo")
    private Double precio;

    @NotNull(message = "La cantidad no puede estar vacia")
    @Min(value = 0, message = "Las existencias no pueden ser negativas")
    private Integer cantidad;

    private Double totalProducto;

    @ManyToOne
    @JoinColumn(name = "categoria_id")
    private Categoria categoria;

    // Nullable for existing catalog rows; new products must select a brand in the service.
    @ManyToOne
    @JoinColumn(name = "marca_id")
    private Marca marca;

    @Column(nullable = false)
    private Boolean activo = Boolean.TRUE;

    @Column(nullable = false, length = 20, columnDefinition = "varchar(20) default 'NO_APLICA'")
    private String tono = "NO_APLICA";

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        ensureDefaults();
        LocalDateTime now = LocalDateTime.now();
        if (this.createdAt == null) {
            this.createdAt = now;
        }
        this.updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }

    @PostLoad
    public void ensureDefaults() {
        if (this.activo == null) {
            this.activo = Boolean.TRUE;
        }
        if (this.tono == null || this.tono.isBlank()) {
            this.tono = "NO_APLICA";
        }
        if (this.totalProducto == null && this.precio != null && this.cantidad != null) {
            this.totalProducto = this.precio * this.cantidad;
        }
    }
}
