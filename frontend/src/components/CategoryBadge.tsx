import React from 'react';
import type { Categoria, CategoriaProducto } from '../types';
import { getCategoryBadgeMeta } from '../utils/formatters';

export interface CategoryBadgeProps {
  category?: Categoria | CategoriaProducto | string | null;
}

export const CategoryBadge: React.FC<CategoryBadgeProps> = ({ category }) => {
  const { label, className } = getCategoryBadgeMeta(category);
  return <span className={className}>{label}</span>;
};
