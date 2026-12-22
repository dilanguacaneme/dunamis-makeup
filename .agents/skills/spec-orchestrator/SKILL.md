---
name: spec-orchestrator
description: >-
  Use this skill when implementing a SPEC or multi-layer feature using the project's
  Spec-Driven Multi-Agent Harness (Orchestrator + Planner -> Tasks + DAG ->
  Backend/Frontend/QA Workers -> QA + Review Gate -> integration on developer -> PR to main).
---

# Spec-Driven Multi-Agent Harness (`spec-orchestrator`)

Este flujo operacionaliza el harness reutilizable ubicado en `.agents/harness/` y las reglas de `AGENTS.md` + `docs/constitution.md`.

## Flujo Obligatorio

```text
SPEC (Entrada)
  │
  ▼
[1. ORCHESTRATOR + PLANNER]
  │  Lee docs/constitution.md, AGENTS.md y specs/spec NNN/...
  │  Genera .agents/harness/runs/<spec-id>/dag.json (usando templates/dag.template.json)
  ▼
[2. VALIDACIÓN DE TASKS + DAG]
  │  python .agents/harness/scripts/dag_runner.py validate <dag.json>
  │  python .agents/harness/scripts/dag_runner.py plan <dag.json>
  ▼
[3. EJECUCIÓN POR ONDAS PARALELAS]
  │  Onda N: Workers con propiedad estricta de rutas (ownedPaths disjuntos):
  │    - Worker Backend  (src/main/**, src/test/**)
  │    - Worker Frontend (frontend/src/**)
  │    - Worker QA       (tests cruzados, paridad Demo/API, E2E)
  │  *En Antigravity*: usar `run_workflow` con `.agents/harness/workflows/spec_orchestrator.py`
  │                   o `invoke_subagent` (Workspace='branch' para ediciones paralelas).
  │  *En Orca*: usar skill `orchestration` (worktrees + DAG de Orca).
  ▼
[4. QA + REVIEW GATE]
  │  powershell -ExecutionPolicy Bypass -File .agents/harness/scripts/verify_gate.ps1 -Gate full
  │  Revisar diff contra Constitución, Seguridad y Accesibilidad.
  ▼
[5. INTEGRACIÓN EN developer → PR A main]
     Asegurar todo integrado y verificado en `developer`, nunca commit directo en `main`.
     Proponer/crear PR con .agents/harness/templates/pr-body.template.md:
       gh pr create --base main --head developer --title "..." --body-file ...
```

## Reglas para Workers

1. **Propiedad de archivos (`ownedPaths`):** Un worker nunca edita archivos asignados a otro worker en la misma onda.
2. **Estado del DAG:** Actualizar cada tarea al iniciar (`in_progress`) y al cerrar (`done` / `failed`):
   `python .agents/harness/scripts/dag_runner.py update <dag.json> <T-001> done`
3. **Verificación previa al cierre:** Ningún worker reporta `done` sin correr los comandos de verificación de su rol en `.agents/harness/config.json`.
4. **Hooks activos (`.agents/hooks.json`):**
   - `PreToolUse` (`pre_tool_guard.py`) bloquea `checkout`/`push --force`/`reset --hard` hacia `main` y pide confirmación al tocar `specs/`, `pom.xml` o `package.json`.
   - `Stop` (`stop_gate.py`) valida `oxlint` y `test-compile` automáticamente si hubo cambios en código fuente.
