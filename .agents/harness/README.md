# Harness SDD Multi-Agente Reutilizable

Harness de ingeniería agéntica basado en tres referentes probados:
1. **Anthropic (*Effective Harnesses for Long-Running Agents*):** separación *Orchestrator/Planner → Workers aislados → Verifier/QA* con estado persistente en disco (`.agents/harness/runs/`).
2. **GitHub Spec-Kit:** flujo gobernado por Constitución → Spec → Plan → Tasks/DAG → Implementación → Convergencia.
3. **`obra/superpowers`:** aislamiento por rama/worktree para edición paralela, verificación obligatoria antes de cerrar tareas y guardrails deterministas.

---

## Estructura de Archivos

```text
.agents/
├── hooks.json                                  # Hooks Antigravity (PreToolUse + Stop)
├── skills/
│   └── spec-orchestrator/SKILL.md              # Runbook del flujo SPEC -> DAG -> Workers -> PR
└── harness/
    ├── config.json                             # Configuración portable del proyecto y gates
    ├── README.md                               # Esta guía
    ├── templates/
    │   ├── dag.template.json                   # Plantilla base de grafo de tareas (DAG)
    │   └── pr-body.template.md                 # Plantilla de PR developer -> main
    ├── scripts/
    │   ├── dag_runner.py                       # Validador de ciclos, ondas paralelas y estado DAG
    │   ├── pre_tool_guard.py                   # Guardrail PreToolUse (protege main, specs, deps)
    │   ├── stop_gate.py                        # Gate automático al finalizar turno con cambios
    │   └── verify_gate.ps1                     # Runner de QA Gate (quick / full) con salida JSON
    ├── workflows/
    │   └── spec_orchestrator.py                # Workflow ejecutable vía `run_workflow`
    └── runs/                                   # Artefactos de ejecución por Spec (dag.json)
```

---

## Comandos Rápidos

### 1. Validar y visualizar un DAG
```powershell
python .agents/harness/scripts/dag_runner.py validate .agents/harness/templates/dag.template.json
python .agents/harness/scripts/dag_runner.py plan .agents/harness/templates/dag.template.json
python .agents/harness/scripts/dag_runner.py next .agents/harness/templates/dag.template.json
```

### 2. Ejecutar el QA Gate determinista
```powershell
# Verificación rápida (branch-guard + oxlint + vite build + mvnw test-compile)
powershell -ExecutionPolicy Bypass -File .agents/harness/scripts/verify_gate.ps1 -Gate quick

# Verificación completa (+ frontend test + mvnw test)
powershell -ExecutionPolicy Bypass -File .agents/harness/scripts/verify_gate.ps1 -Gate full
```

### 3. Ejecutar con `run_workflow` (Antigravity)
Invocar `run_workflow` apuntando a `.agents/harness/workflows/spec_orchestrator.py` con `Args`:
```json
{
  "spec_id": "spec-010",
  "spec_path": "specs/spec 010/010-estabilizacion.spec.md",
  "dry_run": true
}
```
Con `"dry_run": true`, solo genera y valida el DAG; con `"dry_run": false`, lanza las ondas paralelas de workers (`Backend`, `Frontend`, `QA`) y corre el `QA + Review Gate`.

---

## Cómo Reutilizar este Harness en Otro Proyecto

1. Copia la carpeta `.agents/` completa a la raíz del nuevo repositorio.
2. Edita **únicamente** `.agents/harness/config.json`:
   - `project.integrationBranch` / `releaseBranch`
   - `workers.<rol>.ownedPaths` y `verifyCommands`
   - `gates.quick` y `gates.full`
3. No necesitas modificar `dag_runner.py`, `pre_tool_guard.py` ni `verify_gate.ps1`: todos leen su política desde `config.json`.
