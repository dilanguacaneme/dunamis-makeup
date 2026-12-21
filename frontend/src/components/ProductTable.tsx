import React from 'react';
import { Edit2, Trash2, AlertCircle, CheckCircle, Minus, Plus, RotateCcw } from 'lucide-react';
import type { Producto } from '../types';
import { formatCOP } from '../utils/formatters';
import { CategoryBadge } from './CategoryBadge';

interface ProductTableProps {
  products: Producto[];
  onEdit: (product: Producto) => void;
  onDelete: (product: Producto) => void;
  onQuickAdjustStock: (id: number, newCantidad: number) => void;
  updatingStockId: number | null;
  isAdmin?: boolean;
  onReactivate?: (product: Producto) => void;
}

export const ProductTable: React.FC<ProductTableProps> = ({
  products,
  onEdit,
  onDelete,
  onQuickAdjustStock,
  updatingStockId,
  isAdmin = true,
  onReactivate,
}) => {
  return (
    <div className="table-responsive-wrapper">
      <table className="inventory-table">
        <thead>
          <tr>
            <th style={{ width: '4rem' }}>Ref</th>
            <th>Producto</th>
            <th style={{ width: '8.5rem' }}>Marca</th>
            <th style={{ width: '7rem' }}>Categoría</th>
            <th style={{ minWidth: '10rem' }}>Existencias</th>
            <th style={{ textAlign: 'right', width: '8.5rem' }}>Precio Unit.</th>
            <th style={{ textAlign: 'right', width: '8.5rem' }}>Valor Total</th>
            {isAdmin && <th style={{ textAlign: 'center', width: '10.5rem' }}>Ajuste y Acciones</th>}
          </tr>
        </thead>
        <tbody>
          {products.map((product) => {
            const isAgotado = product.cantidad <= 0;
            const isUpdating = updatingStockId === product.id;

            return (
              <tr key={product.id}>
                {/* Ref ID */}
                <td style={{ color: 'var(--color-text-subtle)', fontWeight: 600 }}>
                  #{product.id}
                </td>

                {/* Name */}
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 600, color: product.activo === false ? 'var(--color-text-muted)' : 'var(--color-plum)' }}>
                      {product.nombre}
                    </span>
                    {product.tono && product.tono !== 'NO_APLICA' && (
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          color: 'var(--color-plum)',
                          backgroundColor: 'var(--color-parchment)',
                          border: '1px solid var(--color-border)',
                          padding: '0.1rem 0.45rem',
                          borderRadius: 'var(--radius-sm)',
                        }}
                      >
                        Tono {product.tono}
                      </span>
                    )}
                    {product.activo === false && (
                      <span className="badge-status badge-inactive" style={{ fontSize: '0.7rem', padding: '0.1rem 0.4rem' }}>
                        Inactivo
                      </span>
                    )}
                  </div>
                </td>

                {/* Brand */}
                <td>
                  {product.marca ? (
                    <span
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        color: 'var(--color-rosewood-deep)',
                        backgroundColor: 'var(--color-rose-soft)',
                        padding: '0.2rem 0.55rem',
                        borderRadius: 'var(--radius-sm)',
                        display: 'inline-block',
                      }}
                    >
                      {product.marca.nombre}
                    </span>
                  ) : (
                    <span style={{ fontSize: '0.75rem', color: 'var(--color-text-subtle)' }}>
                      Sin marca
                    </span>
                  )}
                </td>

                {/* Category */}
                <td><CategoryBadge category={product.categoria} /></td>

                {/* Stock - Units only, no ratios, marks zero as Agotado */}
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <span
                      className="tabular-numbers"
                      style={{
                        fontSize: '0.875rem',
                        fontWeight: 700,
                        color: isAgotado ? 'var(--color-crimson)' : 'var(--color-text-main)',
                      }}
                    >
                      {product.cantidad} uds.
                    </span>

                    {isAgotado ? (
                      <span className="badge-stock badge-stock-critical" title="Existencias en cero">
                        <AlertCircle size={11} />
                        <span>Agotado</span>
                      </span>
                    ) : (
                      <span className="badge-stock badge-stock-healthy">
                        <CheckCircle size={11} />
                        <span>Disponible</span>
                      </span>
                    )}
                  </div>
                </td>

                {/* Unit Price */}
                <td style={{ textAlign: 'right' }}>
                  <span className="tabular-numbers" style={{ fontWeight: 600, color: 'var(--color-plum)' }}>
                    {formatCOP(product.precio)}
                  </span>
                </td>

                {/* Total Value */}
                <td style={{ textAlign: 'right' }}>
                  <span
                    className="tabular-numbers"
                    style={{
                      fontWeight: 700,
                      color: 'var(--color-bronze-hover)',
                    }}
                  >
                    {formatCOP(product.totalProducto || product.precio * product.cantidad)}
                  </span>
                </td>

                {/* Admin Stock Stepper & Edit / Delete Actions */}
                {isAdmin && (
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.65rem' }}>
                      {product.activo === false ? (
                        <button
                          type="button"
                          className="btn-outline"
                          onClick={() => onReactivate && onReactivate(product)}
                          style={{
                            padding: '0.25rem 0.55rem',
                            fontSize: '0.75rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                          }}
                          title="Reactivar producto en inventario activo"
                        >
                          <RotateCcw size={13} />
                          <span>Reactivar</span>
                        </button>
                      ) : (
                        <div className="stock-stepper" title="Ajuste rápido de existencias">
                          <button
                            type="button"
                            className="stock-stepper-btn"
                            disabled={product.cantidad <= 0 || isUpdating}
                            onClick={() => onQuickAdjustStock(product.id, Math.max(0, product.cantidad - 1))}
                            title="Restar 1 unidad (no permite valores negativos)"
                            aria-label={`Disminuir existencias de ${product.nombre}`}
                          >
                            <Minus size={12} />
                          </button>
                          <span className="stock-stepper-value tabular-numbers">
                            {product.cantidad}
                          </span>
                          <button
                            type="button"
                            className="stock-stepper-btn"
                            disabled={isUpdating}
                            onClick={() => onQuickAdjustStock(product.id, product.cantidad + 1)}
                            title="Sumar 1 unidad"
                            aria-label={`Aumentar existencias de ${product.nombre}`}
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      )}

                      {/* Edit button */}
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => onEdit(product)}
                        title="Modificar producto"
                        aria-label={`Editar ${product.nombre}`}
                        style={{ padding: '0.35rem' }}
                      >
                        <Edit2 size={15} />
                      </button>

                      {/* Delete button (only for active products) */}
                      {product.activo !== false && (
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => onDelete(product)}
                          title="Eliminar o desactivar producto"
                          aria-label={`Eliminar o desactivar ${product.nombre}`}
                          style={{ padding: '0.35rem', color: 'var(--color-crimson)' }}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
