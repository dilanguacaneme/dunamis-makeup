import type { Categoria, CategoriaProducto } from '../types';

export interface CategoryBadgeMeta {
  label: string;
  className: string;
}

/**
 * Formatea un valor numérico en pesos colombianos (COP) sin decimales.
 */
export const formatCOP = (val: number): string => {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(val);
};

/**
 * Resuelve la etiqueta visible y clases CSS Rosewood para una categoría cosmética.
 */
export const getCategoryBadgeMeta = (
  cat?: Categoria | CategoriaProducto | string | null
): CategoryBadgeMeta => {
  const rawName =
    typeof cat === 'object' && cat !== null
      ? (cat.nombre ?? '')
      : typeof cat === 'string'
      ? cat
      : '';
  const label = rawName.trim() || 'General';
  const normalized = label.toUpperCase();

  if (normalized.includes('ROSTRO')) {
    return { label, className: 'badge-category badge-rostro' };
  }
  if (normalized.includes('CEJAS')) {
    return { label, className: 'badge-category badge-cejas' };
  }
  if (normalized.includes('LABIOS')) {
    return { label, className: 'badge-category badge-labios' };
  }
  if (normalized.includes('OJOS')) {
    return { label, className: 'badge-category badge-ojos' };
  }

  return { label, className: 'badge-category badge-generic' };
};
