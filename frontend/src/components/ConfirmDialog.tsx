import React, { useId, useRef } from 'react';
import { AlertCircle, AlertTriangle, Trash2, X } from 'lucide-react';
import { useAccessibleModal } from '../hooks/useAccessibleModal';

export type ConfirmDialogVariant = 'danger' | 'warning' | 'primary';

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  detail?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmDialogVariant;
  isProcessing?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

const VARIANT_STYLES: Record<
  ConfirmDialogVariant,
  {
    iconBg: string;
    iconColor: string;
    iconBorder: string;
    confirmClassName: string;
  }
> = {
  danger: {
    iconBg: 'var(--color-crimson-light)',
    iconColor: 'var(--color-crimson)',
    iconBorder: 'var(--color-crimson-border)',
    confirmClassName: 'btn-danger',
  },
  warning: {
    iconBg: 'var(--color-accent-gold-light)',
    iconColor: 'var(--color-accent-gold)',
    iconBorder: 'var(--color-accent-gold-border)',
    confirmClassName: 'btn-primary',
  },
  primary: {
    iconBg: 'var(--color-rose-soft)',
    iconColor: 'var(--color-rosewood)',
    iconBorder: 'var(--color-border)',
    confirmClassName: 'btn-primary',
  },
};

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  detail,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  variant = 'danger',
  isProcessing = false,
  onConfirm,
  onCancel,
}) => {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useAccessibleModal({
    isOpen,
    onClose: onCancel,
    disabled: isProcessing,
    containerRef: dialogRef,
    initialFocusRef: cancelButtonRef,
  });

  if (!isOpen) return null;

  const styles = VARIANT_STYLES[variant];
  const Icon =
    variant === 'danger' ? Trash2 : variant === 'warning' ? AlertTriangle : AlertCircle;

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 1200 }}
      onClick={() => {
        if (!isProcessing) {
          onCancel();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="modal-content"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '460px' }}
      >
        {/* Header */}
        <div
          style={{
            padding: '1.15rem 1.4rem',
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
                width: '2rem',
                height: '2rem',
                borderRadius: 'var(--radius-md)',
                backgroundColor: styles.iconBg,
                color: styles.iconColor,
                border: `1px solid ${styles.iconBorder}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Icon size={16} />
            </div>
            <h3
              id={titleId}
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.1rem',
                fontWeight: 700,
                color: 'var(--color-plum)',
              }}
            >
              {title}
            </h3>
          </div>

          <button
            type="button"
            className="btn-ghost"
            onClick={onCancel}
            disabled={isProcessing}
            aria-label="Cerrar diálogo de confirmación"
            style={{ padding: '0.4rem' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '1.4rem' }}>
          <div id={descId}>
            <p
              style={{
                fontSize: '0.92rem',
                color: 'var(--color-text-main)',
                lineHeight: 1.5,
                marginBottom: detail ? '0.65rem' : 0,
              }}
            >
              {message}
            </p>
            {detail && (
              <p
                style={{
                  fontSize: '0.82rem',
                  color: 'var(--color-text-muted)',
                  lineHeight: 1.45,
                }}
              >
                {detail}
              </p>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '0.75rem',
              marginTop: '1.4rem',
            }}
          >
            <button
              ref={cancelButtonRef}
              type="button"
              className="btn-secondary"
              onClick={onCancel}
              disabled={isProcessing}
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              className={styles.confirmClassName}
              onClick={onConfirm}
              disabled={isProcessing}
              style={{ padding: '0.55rem 1.15rem' }}
            >
              {isProcessing ? 'Procesando...' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
