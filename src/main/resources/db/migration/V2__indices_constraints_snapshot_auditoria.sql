-- Migracion V2: indices, restricciones CHECK, snapshot historico de detalle_factura y columnas de auditoria

-- 1. Indices en FKs y filtros frecuentes
CREATE INDEX IF NOT EXISTS idx_producto_activo ON producto (activo);
CREATE INDEX IF NOT EXISTS idx_producto_cantidad ON producto (cantidad);
CREATE INDEX IF NOT EXISTS idx_producto_marca_id ON producto (marca_id);
CREATE INDEX IF NOT EXISTS idx_producto_categoria_id ON producto (categoria_id);

CREATE INDEX IF NOT EXISTS idx_factura_vendedor_usuario ON factura (vendedor_usuario);
CREATE INDEX IF NOT EXISTS idx_factura_fecha_id ON factura (fecha, id);
CREATE INDEX IF NOT EXISTS idx_factura_anulada ON factura (anulada);
CREATE INDEX IF NOT EXISTS idx_factura_estado_pago ON factura (estado_pago);

CREATE INDEX IF NOT EXISTS idx_detalle_factura_factura_id ON detalle_factura (factura_id);
CREATE INDEX IF NOT EXISTS idx_detalle_factura_producto_id ON detalle_factura (producto_id);

CREATE INDEX IF NOT EXISTS idx_abono_factura_factura_fecha_id ON abono_factura (factura_id, fecha, id);

-- 2. Columnas snapshot historico en detalle_factura y backfill desde producto / marcas
ALTER TABLE detalle_factura ADD COLUMN IF NOT EXISTS producto_nombre VARCHAR(255);
ALTER TABLE detalle_factura ADD COLUMN IF NOT EXISTS producto_tono VARCHAR(20);
ALTER TABLE detalle_factura ADD COLUMN IF NOT EXISTS marca_nombre VARCHAR(80);

UPDATE detalle_factura df
SET
    producto_nombre = COALESCE(df.producto_nombre, (SELECT p.nombre FROM producto p WHERE p.id = df.producto_id)),
    producto_tono = COALESCE(df.producto_tono, (SELECT p.tono FROM producto p WHERE p.id = df.producto_id)),
    marca_nombre = COALESCE(df.marca_nombre, (SELECT m.nombre FROM producto p JOIN marcas m ON m.id = p.marca_id WHERE p.id = df.producto_id))
WHERE df.producto_id IS NOT NULL
  AND (df.producto_nombre IS NULL OR df.producto_tono IS NULL OR df.marca_nombre IS NULL);

-- 3. Columnas de auditoria temporal en tablas maestras y backfill
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS created_at TIMESTAMP;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP;
UPDATE usuarios
SET created_at = COALESCE(created_at, CURRENT_TIMESTAMP),
    updated_at = COALESCE(updated_at, CURRENT_TIMESTAMP)
WHERE created_at IS NULL OR updated_at IS NULL;

ALTER TABLE marcas ADD COLUMN IF NOT EXISTS created_at TIMESTAMP;
ALTER TABLE marcas ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP;
UPDATE marcas
SET created_at = COALESCE(created_at, CURRENT_TIMESTAMP),
    updated_at = COALESCE(updated_at, CURRENT_TIMESTAMP)
WHERE created_at IS NULL OR updated_at IS NULL;

ALTER TABLE categorias ADD COLUMN IF NOT EXISTS created_at TIMESTAMP;
ALTER TABLE categorias ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP;
UPDATE categorias
SET created_at = COALESCE(created_at, CURRENT_TIMESTAMP),
    updated_at = COALESCE(updated_at, CURRENT_TIMESTAMP)
WHERE created_at IS NULL OR updated_at IS NULL;

ALTER TABLE producto ADD COLUMN IF NOT EXISTS created_at TIMESTAMP;
ALTER TABLE producto ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP;
UPDATE producto
SET created_at = COALESCE(created_at, CURRENT_TIMESTAMP),
    updated_at = COALESCE(updated_at, CURRENT_TIMESTAMP)
WHERE created_at IS NULL OR updated_at IS NULL;

-- 4. Restricciones CHECK de integridad numerica
ALTER TABLE producto ADD CONSTRAINT chk_producto_cantidad_non_neg CHECK (cantidad >= 0);
ALTER TABLE producto ADD CONSTRAINT chk_producto_precio_non_neg CHECK (precio >= 0);
ALTER TABLE abono_factura ADD CONSTRAINT chk_abono_monto_pos CHECK (monto > 0);
ALTER TABLE factura ADD CONSTRAINT chk_factura_saldo_non_neg CHECK (saldo_pendiente IS NULL OR saldo_pendiente >= 0);
