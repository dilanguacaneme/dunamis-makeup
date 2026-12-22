package com.dunamis.makeup.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

@Entity
@Getter
@Setter
public class DetalleFactura {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne
    @JoinColumn(name = "factura_id")
    @JsonIgnore
    private Factura factura;

    @ManyToOne
    @JoinColumn(name = "producto_id")
    private Producto producto;

    @NotNull(message = "La cantidad del detalle es obligatoria")
    @Positive(message = "La cantidad del detalle debe ser mayor que cero")
    private Integer cantidad;

    private Double precioUnitario;

    private Double subtotal;

    @Column(name = "producto_nombre", length = 255)
    private String productoNombre;

    @Column(name = "producto_tono", length = 20)
    private String productoTono;

    @Column(name = "marca_nombre", length = 80)
    private String marcaNombre;
}
