package com.dunamis.makeup.dto.factura;

import com.dunamis.makeup.entity.DetalleFactura;
import com.dunamis.makeup.entity.Producto;

public record DetalleFacturaResponse(
    Long id,
    Long productoId,
    String productoNombre,
    String productoTono,
    String marcaNombre,
    Double precioUnitario,
    Integer cantidad,
    Double subtotal
) {
    public DetalleFacturaResponse(
        Long id,
        Long productoId,
        String productoNombre,
        Double precioUnitario,
        Integer cantidad,
        Double subtotal
    ) {
        this(id, productoId, productoNombre, "NO_APLICA", null, precioUnitario, cantidad, subtotal);
    }

    public static DetalleFacturaResponse fromEntity(DetalleFactura detalle) {
        Producto producto = detalle.getProducto();
        Long prodId = producto != null ? producto.getId() : null;
        String prodNombre = (detalle.getProductoNombre() != null && !detalle.getProductoNombre().isBlank())
                ? detalle.getProductoNombre()
                : (producto != null ? producto.getNombre() : "Producto Desconocido");
        String prodTono = (detalle.getProductoTono() != null && !detalle.getProductoTono().isBlank())
                ? detalle.getProductoTono()
                : (producto != null && producto.getTono() != null && !producto.getTono().isBlank()
                        ? producto.getTono()
                        : "NO_APLICA");
        String marcaNombre = (detalle.getMarcaNombre() != null && !detalle.getMarcaNombre().isBlank())
                ? detalle.getMarcaNombre()
                : (producto != null && producto.getMarca() != null
                        ? producto.getMarca().getNombre()
                        : null);
        Double precioUnit = detalle.getPrecioUnitario() != null
                ? detalle.getPrecioUnitario()
                : (producto != null ? producto.getPrecio() : 0.0);
        return new DetalleFacturaResponse(
                detalle.getId(),
                prodId,
                prodNombre,
                prodTono,
                marcaNombre,
                precioUnit,
                detalle.getCantidad(),
                detalle.getSubtotal() != null ? detalle.getSubtotal() : 0.0
        );
    }
}
