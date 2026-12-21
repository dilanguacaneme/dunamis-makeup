import React, { useRef, useState } from 'react';
import { X, Sparkles, Tag, Layers } from 'lucide-react';
import type { Producto, ProductoInput, Marca, Categoria } from '../types';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { formatCOP } from '../utils/formatters';

interface ProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (input: ProductoInput, editingId?: number) => Promise<void>;
  editingProduct: Producto | null;
  brands: Marca[];
  categories?: Categoria[];
  onOpenBrandManagement?: () => void;
  onOpenCategoryManagement?: () => void;
  isAdmin?: boolean;
}

export const ProductModal: React.FC<ProductModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  editingProduct,
  brands,
  categories = [],
  onOpenBrandManagement,
  onOpenCategoryManagement,
  isAdmin,
}) => {
  if (!isOpen) return null;

  return (
    <ProductModalContent
      key={editingProduct ? editingProduct.id : 'new'}
      editingProduct={editingProduct}
      onClose={onClose}
      onSubmit={onSubmit}
      brands={brands}
      categories={categories}
      onOpenBrandManagement={onOpenBrandManagement}
      onOpenCategoryManagement={onOpenCategoryManagement}
      isAdmin={isAdmin}
    />
  );
};

interface ProductModalContentProps {
  editingProduct: Producto | null;
  onClose: () => void;
  onSubmit: (input: ProductoInput, editingId?: number) => Promise<void>;
  brands: Marca[];
  categories: Categoria[];
  onOpenBrandManagement?: () => void;
  onOpenCategoryManagement?: () => void;
  isAdmin?: boolean;
}

const ProductModalContent: React.FC<ProductModalContentProps> = ({
  editingProduct,
  onClose,
  onSubmit,
  brands,
  categories,
  onOpenBrandManagement,
  onOpenCategoryManagement,
  isAdmin,
}) => {
  const [nombre, setNombre] = useState(editingProduct ? editingProduct.nombre : '');
  const [precio, setPrecio] = useState<number | ''>(editingProduct ? editingProduct.precio : '');
  const [cantidad, setCantidad] = useState<number | ''>(editingProduct ? editingProduct.cantidad : '');

  const activeCategories = categories.filter(
    (c) => c.activa !== false || (editingProduct && typeof editingProduct.categoria === 'object' && editingProduct.categoria?.id === c.id)
  );

  const [categoriaId, setCategoriaId] = useState<number | ''>(() => {
    if (editingProduct) {
      if (typeof editingProduct.categoria === 'object' && editingProduct.categoria !== null) {
        return editingProduct.categoria.id;
      }
      const found = categories.find(
        (c) => c.nombre.toLowerCase() === String(editingProduct.categoria).toLowerCase()
      );
      if (found) return found.id;
    }
    return activeCategories.length > 0 ? activeCategories[0].id : '';
  });

  const activeBrands = brands.filter(
    (b) => b.activa !== false || (editingProduct?.marca?.id === b.id)
  );

  const [marcaId, setMarcaId] = useState<number | ''>(
    editingProduct?.marca?.id
      ? editingProduct.marca.id
      : activeBrands.length > 0
        ? activeBrands[0].id
        : ''
  );
  const [tono, setTono] = useState<string>(
    editingProduct?.tono && editingProduct.tono !== 'NO_APLICA'
      ? editingProduct.tono
      : 'NO_APLICA'
  );
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);

  useAccessibleModal({
    isOpen: true,
    onClose,
    disabled: isSubmitting,
    containerRef: modalRef,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!nombre.trim()) {
      setError('Por favor indica el nombre del producto cosmético.');
      return;
    }

    if (!marcaId) {
      setError('Debes seleccionar una marca para el producto.');
      return;
    }

    if (!categoriaId) {
      setError('Debes seleccionar una categoría para el producto.');
      return;
    }

    if (precio === '' || Number(precio) < 0) {
      setError('El precio unitario no puede ser negativo.');
      return;
    }

    if (cantidad === '' || Number(cantidad) < 0) {
      setError('Las existencias no pueden ser un número negativo.');
      return;
    }

    try {
      setIsSubmitting(true);
      const selectedCat = categories.find((c) => c.id === Number(categoriaId));
      await onSubmit(
        {
          nombre: nombre.trim(),
          precio: Math.round(Number(precio)),
          cantidad: Math.round(Number(cantidad)),
          categoriaId: Number(categoriaId),
          categoria: selectedCat?.nombre,
          marca: {
            id: Number(marcaId),
          },
          tono: tono || 'NO_APLICA',
        },
        editingProduct ? editingProduct.id : undefined
      );
      onClose();
    } catch (err: any) {
      setError(err.message || 'Ocurrió un error al guardar el producto.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const calculatedTotal =
    typeof precio === 'number' && typeof cantidad === 'number' ? precio * cantidad : 0;

  return (
    <div
      className="modal-backdrop"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        ref={modalRef}
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-modal-title"
        tabIndex={-1}
      >
      {/* Header */}
      <div
        style={{
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid var(--color-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: 'var(--color-rose-subtle)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <div
            style={{
              width: '2.1rem',
              height: '2.1rem',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'var(--color-rosewood)',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Sparkles size={16} />
          </div>
          <h2
            id="product-modal-title"
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '1.15rem',
              fontWeight: 700,
              color: 'var(--color-rosewood-deep)',
            }}
          >
            {editingProduct ? 'Modificar Producto' : 'Registrar Nuevo Producto'}
          </h2>
        </div>
        <button
          type="button"
          className="btn-ghost"
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Cerrar modal de producto"
          style={{ padding: '0.4rem' }}
        >
          <X size={18} />
        </button>
      </div>

      {/* Form Body */}
      <form onSubmit={handleSubmit} style={{ padding: '1.5rem' }}>
        {error && (
          <div
            style={{
              backgroundColor: 'var(--color-crimson-light)',
              border: '1px solid var(--color-crimson-border)',
              color: 'var(--color-crimson)',
              fontSize: '0.85rem',
              padding: '0.75rem 1rem',
              borderRadius: 'var(--radius-md)',
              marginBottom: '1.25rem',
            }}
          >
            {error}
          </div>
        )}

        {/* Nombre */}
        <div className="form-group">
          <label className="form-label" htmlFor="product-name">
            Nombre de la referencia cosmética
          </label>
          <input
            id="product-name"
            type="text"
            className="form-input"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej: Base Sérum Hidratante Glow"
            required
          />
        </div>

        {/* Row: Brand & Category */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          {/* Brand select */}
          <div className="form-group">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label className="form-label" htmlFor="product-brand">
                Marca cosmética
              </label>
              {isAdmin && onOpenBrandManagement && (
                <button
                  type="button"
                  onClick={onOpenBrandManagement}
                  className="btn-ghost"
                  style={{ fontSize: '0.75rem', padding: '0.1rem 0.35rem', color: 'var(--color-rosewood)' }}
                  title="Gestionar marcas registradas"
                >
                  <Tag size={12} />
                  <span>Gestionar</span>
                </button>
              )}
            </div>
            <select
              id="product-brand"
              className="form-select"
              value={marcaId}
              onChange={(e) => setMarcaId(Number(e.target.value))}
              required
            >
              <option value="" disabled>
                Seleccionar marca...
              </option>
              {activeBrands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nombre}{b.activa === false ? ' (Inactiva)' : ''}
                </option>
              ))}
            </select>
            <span className="form-hint">
              Marcas activas disponibles en el catálogo.
            </span>
          </div>

          {/* Categoría */}
          <div className="form-group">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label className="form-label" htmlFor="product-cat">
                Zona cosmética / Categoría
              </label>
              {isAdmin && onOpenCategoryManagement && (
                <button
                  type="button"
                  onClick={onOpenCategoryManagement}
                  className="btn-ghost"
                  style={{ fontSize: '0.75rem', padding: '0.1rem 0.35rem', color: 'var(--color-rosewood)' }}
                  title="Gestionar categorías cosméticas"
                >
                  <Layers size={12} />
                  <span>Gestionar</span>
                </button>
              )}
            </div>
            <select
              id="product-cat"
              className="form-select"
              value={categoriaId}
              onChange={(e) => setCategoriaId(Number(e.target.value))}
              required
            >
              <option value="" disabled>
                Seleccionar categoría...
              </option>
              {activeCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}{c.activa === false ? ' (Inactiva)' : ''}
                </option>
              ))}
            </select>
            <span className="form-hint">
              Categorías activas disponibles en el catálogo.
            </span>
          </div>
        </div>

        {/* Grid row: Precio y Cantidad */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div className="form-group">
            <label className="form-label" htmlFor="product-price">
              Precio unitario (COP)
            </label>
            <input
              id="product-price"
              type="number"
              min="0"
              step="1"
              className="form-input"
              value={precio}
              onChange={(e) => setPrecio(e.target.value === '' ? '' : Number(e.target.value))}
              placeholder="Ej: 86000"
              required
            />
            <span className="form-hint">
              Valores enteros en COP (ej. 86000).
            </span>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="product-qty">
              Existencias disponibles (uds.)
            </label>
            <input
              id="product-qty"
              type="number"
              min="0"
              step="1"
              className="form-input"
              value={cantidad}
              onChange={(e) => setCantidad(e.target.value === '' ? '' : Number(e.target.value))}
              placeholder="Ej: 15"
              required
            />
            <span className="form-hint">
              Unidades actuales en almacén (no negativo).
            </span>
          </div>
        </div>

        {/* Tono cosmético (Spec 009 - RF-013, RF-014) */}
        <div className="form-group">
          <label className="form-label" htmlFor="product-tone">
            Tono cosmético
          </label>
          <select
            id="product-tone"
            className="form-select"
            value={tono}
            onChange={(e) => setTono(e.target.value)}
          >
            <option value="NO_APLICA">No aplica (Sin tono)</option>
            <option value="1">Tono 1</option>
            <option value="2">Tono 2</option>
            <option value="3">Tono 3</option>
            <option value="4">Tono 4</option>
            <option value="5">Tono 5</option>
            <option value="6">Tono 6</option>
            <option value="7">Tono 7</option>
            <option value="8">Tono 8</option>
            <option value="9">Tono 9</option>
            <option value="10">Tono 10</option>
          </select>
          <span className="form-hint">
            Selecciona el número de tono para bases, correctores o polvos.
          </span>
        </div>

        {/* Total calculation indicator */}
        <div
          style={{
            backgroundColor: 'var(--color-rose-subtle)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md)',
            padding: '0.75rem 1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '1.5rem',
          }}
        >
          <span style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
            Valoración total lote:
          </span>
          <span
            className="tabular-numbers"
            style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--color-rosewood-deep)' }}
          >
            {formatCOP(calculatedTotal)}
          </span>
        </div>

        {/* Footer Actions */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </button>
          <button type="submit" className="btn-primary" disabled={isSubmitting}>
            {isSubmitting
              ? 'Guardando...'
              : editingProduct
              ? 'Actualizar producto'
              : 'Guardar en inventario'}
          </button>
        </div>
      </form>
      </div>
    </div>
  );
};
