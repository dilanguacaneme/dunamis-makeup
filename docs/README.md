# Documentación del Proyecto — Dunamis Makeup

Este directorio centraliza la gobernanza técnica, las guías operativas del harness SDD, los diagnósticos de auditoría y los roadmaps de evolución de **Dunamis Makeup**.

---

## Índice por Categoría

### 1. Gobernanza y Estándares (Lectura Obligatoria)
| Documento | Propósito | Cuándo consultarlo |
|---|---|---|
| [`constitution.md`](./constitution.md) | Los **12 Principios Constitucionales** del proyecto (stack, DTOs, CSRF, `@Transactional`, borrado lógico, tests y formato de errores). | Siempre antes de planificar, escribir código o aprobar una Spec. |
| [`checklist-sdd.md`](./checklist-sdd.md) | Diagnóstico fundacional pre-SDD y checklist histórico por dependencias de los módulos `001` a `006`. | Referencia histórica de la evolución inicial del proyecto. |

### 2. Operación y Harness SDD Multi-Agente
| Documento | Propósito | Cuándo consultarlo |
|---|---|---|
| [`guia-harness-sdd.md`](./guia-harness-sdd.md) | Guía completa del **Harness SDD** (`.agents/`): explicación para principiantes, referencia técnica de hooks (`PreToolUse`, `Stop`), `dag_runner.py`, `verify_gate.ps1`, flujo `spec_orchestrator.py` y mejoras futuras. | Al comenzar a trabajar con specs/workers o al reutilizar `.agents/` en otro repositorio. |

### 3. Auditoría y Planificación de Mejoras
| Documento | Propósito | Cuándo consultarlo |
|---|---|---|
| [`auditoria-integral-dunamis-makeup.md`](./auditoria-integral-dunamis-makeup.md) | Informe de auditoría técnica en 8 dimensiones (QA funcional, código, seguridad, rendimiento, UI/UX, base de datos, accesibilidad WCAG y SEO) realizada el 2026-12-14. | Para entender el estado base del sistema y los hallazgos que justifican nuevas specs. |
| [`roadmap-specs-auditoria.md`](./roadmap-specs-auditoria.md) | Agrupación de los hallazgos de la auditoría en 4 specs compatibles (`spec 010` a `spec 013`), con prioridades, alcance y distribución por workers (`Backend`, `Frontend`, `QA`). | Antes de abrir o ejecutar las specs `010`–`013`. |

---

## Rutas de Lectura Recomendadas

- **Primera vez usando el proyecto y el Harness:**
  1. [`constitution.md`](./constitution.md) → 2. [`guia-harness-sdd.md`](./guia-harness-sdd.md) → 3. [`../AGENTS.md`](../AGENTS.md)
- **Implementar o revisar una mejora derivada de la auditoría:**
  1. [`roadmap-specs-auditoria.md`](./roadmap-specs-auditoria.md) → 2. [`auditoria-integral-dunamis-makeup.md`](./auditoria-integral-dunamis-makeup.md) → 3. Carpeta `specs/spec NNN/` correspondiente.

---

## Convención de Organización
- Con **5 documentos base**, los archivos se mantienen en el nivel raíz de `docs/` para preservar intactas las referencias normativas existentes en `AGENTS.md`, `CODEX.md`, `.agents/harness/config.json` y `specs/spec 001`–`010`.
- Si en el futuro `docs/` supera ~10–12 archivos (por ejemplo, múltiples auditorías periódicas o ADRs), se recomienda crear subcarpetas (`docs/auditorias/`, `docs/adr/`, `docs/guias/`) manteniendo siempre `docs/constitution.md` en la raíz de `docs/`.
