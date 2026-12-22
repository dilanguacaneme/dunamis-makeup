import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface PaginationControlsProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  itemLabel?: string;
}

export const PaginationControls: React.FC<PaginationControlsProps> = ({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  itemLabel = 'resultados',
}) => {
  if (pageSize <= 0 || totalItems <= pageSize) {
    return null;
  }

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(safePage * pageSize, totalItems);
  const isFirstPage = safePage <= 1;
  const isLastPage = safePage >= totalPages;

  return (
    <nav
      aria-label="Paginación de resultados"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
        marginTop: '1rem',
        padding: '0.75rem 1rem',
        backgroundColor: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: 'var(--shadow-subtle)',
      }}
    >
      <p
        className="tabular-numbers"
        style={{
          margin: 0,
          fontSize: '0.84rem',
          color: 'var(--color-text-muted)',
          fontWeight: 500,
        }}
      >
        Mostrando{' '}
        <strong style={{ color: 'var(--color-text-main)' }}>
          {startItem}–{endItem}
        </strong>{' '}
        de <strong style={{ color: 'var(--color-text-main)' }}>{totalItems}</strong>{' '}
        {itemLabel}
      </p>

      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.5rem',
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          className="btn-secondary"
          onClick={() => onPageChange(safePage - 1)}
          disabled={isFirstPage}
          aria-label="Página anterior"
          style={{
            padding: '0.45rem 0.85rem',
            fontSize: '0.84rem',
          }}
        >
          <ChevronLeft size={16} aria-hidden="true" />
          <span>Anterior</span>
        </button>

        <span
          aria-live="polite"
          className="tabular-numbers"
          style={{
            padding: '0.4rem 0.75rem',
            fontSize: '0.84rem',
            fontWeight: 600,
            color: 'var(--color-rosewood-deep)',
            backgroundColor: 'var(--color-rose-subtle)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md)',
          }}
        >
          Página {safePage} de {totalPages}
        </span>

        <button
          type="button"
          className="btn-secondary"
          onClick={() => onPageChange(safePage + 1)}
          disabled={isLastPage}
          aria-label="Página siguiente"
          style={{
            padding: '0.45rem 0.85rem',
            fontSize: '0.84rem',
          }}
        >
          <span>Siguiente</span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
};

export default PaginationControls;
