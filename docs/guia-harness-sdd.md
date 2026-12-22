# Guía Completa del Harness SDD Multi-Agente — Dunamis Makeup

> **Propósito de este documento:** Explicar de forma clara y completa qué es el **Harness** implementado en `.agents/`, qué hace exactamente cada archivo, cómo usarlo paso a paso (tanto si es tu primera vez como si eres un perfil técnico), cómo reutilizarlo en otros proyectos y qué mejoras futuras se recomiendan específicamente para **Dunamis Makeup**.

---

## 1. ¿Qué es este Harness y para qué sirve? (Explicación para Principiantes)

Cuando trabajas con una IA programando, pueden pasar dos problemas frecuentes si no hay controles:
1. **Desorden en tareas grandes:** Si le pides algo complejo en un solo chat, la IA mezcla Backend, Frontend y pruebas a la vez, olvida requisitos o edita archivos sin terminar otros.
2. **Errores accidentales:** La IA podría intentar trabajar directo en `main`, borrar cambios, agregar librerías sin permiso o decir "ya terminé" cuando el proyecto ni siquiera compila.

El **Harness** es el "sistema de seguridad, planos y control de calidad" que rodea a la IA. Si la IA es el **constructor**, el harness es:
- **El portero de seguridad:** bloquea comandos peligrosos y pide permiso antes de tocar archivos delicados.
- **El director de obra (Orchestrator + Planner):** lee la especificación (`SPEC`) y divide el trabajo en tareas pequeñas con orden lógico (**Ondas**).
- **Los equipos especializados (Workers):** uno trabaja solo en Backend (Java), otro solo en Frontend (React) y otro en QA/Pruebas, sin pisarse entre sí.
- **El inspector final (Gate):** corre automáticamente el linter, compilación y tests antes de aprobar el trabajo.

### Mini-Glosario (Conceptos clave en lenguaje simple)
| Concepto | ¿Qué significa en palabras simples? |
|---|---|
| **Harness** | Conjunto de reglas, scripts, hooks y plantillas que guían y controlan a la IA para que trabaje con calidad repetible. |
| **Spec / Plan / Tasks** | Los 3 documentos base en `specs/spec NNN/`: **Qué** hay que hacer (`spec`), **Cómo** hacerlo técnicamente (`plan`) y la **Lista de chequeo** (`tasks`). |
| **Orchestrator + Planner** | Rol inicial que lee la Spec y la Constitución (`docs/constitution.md`) para dividir el trabajo en un mapa de tareas. |
| **DAG** | *(Grafo Acíclico Dirigido)*: nombre técnico para una **lista de tareas con dependencias** sin círculos (ej. *"QA solo empieza cuando Backend y Frontend terminen"*). |
| **Onda (Wave)** | Grupo de tareas que no dependen entre sí y pueden ejecutarse **al mismo tiempo (en paralelo)**. |
| **Worker** | Agente enfocado en un único dominio (`backend`, `frontend` o `qa`) con permiso exclusivo sobre ciertas carpetas (`ownedPaths`). |
| **Hook** | Script automático que se ejecuta solo en momentos clave (antes de ejecutar una herramienta o justo al terminar un turno). |
| **Gate (Quality Gate)** | "Puerta / semáforo" de calidad: ejecuta las validaciones del proyecto y responde **APROBADO** o **RECHAZADO**. |
| **Dry-run** | Modo "simulacro": planifica y valida el DAG sin modificar ni una sola línea de código real. |

---

## 2. Referentes de Arquitectura e Inspiración

El harness fue diseñado combinando prácticas probadas de tres referentes reconocidos de la industria, implementado **100% con herramientas nativas** (Python stdlib, PowerShell, `hooks.json` y `run_workflow`) sin añadir dependencias en `pom.xml` ni `package.json`:

1. **Anthropic (*Effective Harnesses for Long-Running Agents*):** patrón *Orchestrator-Worker* + estado persistente en disco (`.agents/harness/runs/<spec-id>/dag.json`) para retomar trabajo entre sesiones sin perder contexto.
2. **GitHub Spec-Kit (`github/spec-kit`):** disciplina *Spec-Driven Development* (Constitución → Spec → Plan → Tasks/DAG → Implementación → Convergencia).
3. **`obra/superpowers`:** aislamiento por rama/workspace en ediciones paralelas, propiedad estricta de rutas y verificación obligatoria antes de dar una tarea por terminada.

---

## 3. Estructura Completa del Harness

```text
.agents/
├── hooks.json                                  # Registro de hooks automáticos de Antigravity (PreToolUse y Stop)
├── skills/
│   └── spec-orchestrator/
│       └── SKILL.md                            # Runbook operativo que enseña al agente el flujo SDD completo
└── harness/
    ├── config.json                             # Configuración centralizada y portable del proyecto
    ├── README.md                               # Guía rápida de referencia
    ├── templates/
    │   ├── dag.template.json                   # Plantilla estándar de un grafo de tareas (DAG)
    │   └── pr-body.template.md                 # Plantilla estándar para Pull Requests de developer -> main
    ├── scripts/
    │   ├── dag_runner.py                       # Motor DAG: valida aciclicidad, calcula ondas y actualiza estados
    │   ├── pre_tool_guard.py                   # Hook PreToolUse: guardrails sobre git, specs/ y dependencias
    │   ├── stop_gate.py                        # Hook Stop: verificación rápida automática al cerrar turno con código
    │   └── verify_gate.ps1                     # Runner determinista de Quality Gate (quick / full)
    ├── workflows/
    │   └── spec_orchestrator.py                # Orquestador ejecutable mediante la herramienta `run_workflow`
    └── runs/                                   # Carpeta de estado por ejecución (ej. runs/spec-010/dag.json)
```

### Flujo Visual de Punta a Punta

```text
1. Entrada: SPEC aprobada (specs/spec NNN/*.spec.md + *.plan.md + *.tasks.md)
       │
       ▼
2. ORCHESTRATOR + PLANNER
   - Lee docs/constitution.md, AGENTS.md y la SPEC
   - Descompone en tareas con dependencias y ownedPaths disjuntos
   - Genera .agents/harness/runs/<spec-id>/dag.json
       │
       ▼
3. VALIDACIÓN DETERMINISTA DEL DAG (dag_runner.py validate / plan)
   - Comprueba que no hay ciclos ni dependencias rotas
   - Agrupa en Ondas de ejecución
       │
       ▼
4. EJECUCIÓN POR ONDAS DE WORKERS
   ├── Onda 1 (Paralela):
   │     ├── Worker Backend  (src/main/**, src/test/**)
   │     └── Worker Frontend (frontend/src/**)
   └── Onda 2 (Secuencial, depende de Onda 1):
         └── Worker QA       (pruebas cruzadas, paridad Demo/Backend)
       │
       ▼
5. QA + REVIEW GATE (verify_gate.ps1 -Gate full)
   - Verifica rama != main, oxlint, vite build, frontend test y mvnw test
   - Revisa diff contra Constitución y seguridad
       │
       ▼
6. INTEGRACIÓN EN `developer` ──▶ PULL REQUEST A `main` (gh pr create)
```

---

## 4. Qué hace exactamente cada archivo (Referencia Técnica)

### 4.1 `.agents/harness/config.json` (El Cerebro Portable)
Define toda la política específica del proyecto para que **ningún script tenga rutas o comandos quemados (*hardcoded*)**:
- **`project`:**
  - `integrationBranch`: `"developer"` (rama donde se integran cambios).
  - `releaseBranch`: `"main"` y `protectedBranches`: `["main", "master"]`.
  - `constitutionPath`: `"docs/constitution.md"`, `rulesPath`: `"AGENTS.md"`, `specsDir`: `"specs"`, `runsDir`: `".agents/harness/runs"`.
- **`guardrails`:**
  - `confirmPaths`: `["specs/", "pom.xml", "frontend/package.json"]` (disparan confirmación `ask` al intentar editarse).
  - `blockedCommands`: `["git push --force", "git push -f", "git reset --hard"]` (bloqueo `deny`).
  - `protectReleaseBranchCheckout` / `protectReleaseBranchDirectPush`: `true`.
- **`workers`:** define los roles `backend`, `frontend` y `qa` con sus `ownedPaths` y `verifyCommands` locales.
- **`gates`:**
  - `quick`: `npm --prefix frontend run lint`, `npm --prefix frontend run build`, `.\mvnw.cmd test-compile`.
  - `full`: los tres anteriores + `npm --prefix frontend test` + `.\mvnw.cmd test`.

### 4.2 `.agents/hooks.json` + Scripts de Guardia (`PreToolUse` y `Stop`)
Se ejecutan **automáticamente** en Antigravity sin intervención manual:

1. **`pre_tool_guard.py` (`PreToolUse` sobre `run_command | write_file | edit_file`):**
   - Recibe por `stdin` el JSON del paso (`toolCall.name`, `toolCall.args`, `cwd`) y emite en `stdout` una decisión (`allow`, `ask` o `deny`):
   - **Bloquea (`deny`):**
     - Comandos destructivos (`git push --force`, `git push -f`, `git reset --hard`).
     - `git checkout main` / `git switch main` (o `master`).
     - `git commit` / `merge` / `rebase` / `cherry-pick` si el `HEAD` actual está en una rama protegida.
     - `git push ... main` (o `master`). *(Nota: sí permite `git diff main`, `git log main` y `gh pr create --base main`).*
   - **Pide confirmación (`ask`):**
     - `gh pr create` (antes de abrir un Pull Request en GitHub).
     - `write_file` o `edit_file` sobre rutas dentro de `specs/`, `pom.xml` o `frontend/package.json` (protege reglas #3 y #4 de `AGENTS.md`).
   - **Permite (`allow`):** cualquier otra operación válida sobre `src/`, `frontend/src/`, `docs/`, etc.
   - *Fail-open ante JSON corrupto:* si el hook fallara al leer `stdin`, retorna `allow` para no bloquear el entorno.

2. **`stop_gate.py` (`Stop`):**
   - Se dispara cuando el agente está por cerrar su respuesta (`terminationReason == "NO_TOOL_CALL"`).
   - **No molesta en conversaciones normales:** consulta `git status --porcelain`. Si no hay archivos modificados en `src/`, `pom.xml`, `frontend/src/` o `frontend/package.json`, retorna `{}` al instante.
   - Si sí hay cambios en Frontend y/o Backend, ejecuta los chequeos rápidos (`npm --prefix frontend run lint` y/o `.\mvnw.cmd test-compile -q`).
   - Si alguno falla, responde `{"decision": "continue", "reason": "..."}` obligando al agente a corregir el error antes de entregarte la respuesta.
   - Verifica `continuationActive` para no entrar nunca en bucles infinitos.

### 4.3 `.agents/harness/scripts/dag_runner.py` (Motor de Grafo de Tareas)
CLI en Python stdlib para gestionar cualquier archivo `dag.json`:
- **Validaciones que realiza:**
  - IDs únicos no vacíos.
  - `worker` perteneciente a `{backend, frontend, qa, review, planner, docs}`.
  - `status` perteneciente a `{pending, in_progress, done, failed, blocked, skipped}`.
  - Existencia de todas las dependencias en `dependsOn` y ausencia de auto-dependencias.
  - Ausencia de ciclos mediante ordenamiento topológico (algoritmo de Kahn), agrupando las tareas por **ondas** ordenadas alfabéticamente.
- **Subcomandos disponibles:**
  - `validate <dag.json>` → Devuelve JSON `{ "valid": true, "specId": ..., "taskCount": ..., "waveCount": ... }` (exit code `1` si hay ciclo o error).
  - `plan <dag.json>` → Imprime las ondas (`Paralela` / `Secuencial`), trabajadores y dependencias en Markdown legible.
  - `next <dag.json>` → Devuelve en JSON las tareas en estado `pending` cuyas dependencias ya están `done` o `skipped`.
  - `update <dag.json> <task_id> <status> [--notes "..."]` → Actualiza el estado de una tarea y recalcula el estado global del DAG (`in_progress`, `completed` o `failed`).

### 4.4 `.agents/harness/scripts/verify_gate.ps1` (Semáforo Determinista)
Script PowerShell que lee `config.json` y ejecuta secuencialmente:
1. **`branch-guard`**: verifica que la rama activa NO esté en `protectedBranches` (`main`/`master`).
2. Todos los comandos definidos en `gates.quick` o `gates.full`, midiendo duración de cada paso y recortando el detalle de error a los últimos 400 caracteres.
- Parámetros:
  - `-Gate quick` *(por defecto)* o `-Gate full`
  - `-Json` *(opcional, útil para automatizaciones o workflows)*
- Retorna código de salida `0` únicamente si `branch-guard` y todos los checks requeridos pasaron.

### 4.5 `.agents/harness/workflows/spec_orchestrator.py` (Orquestador Automático)
Script diseñado para ejecutarse con la herramienta **`run_workflow`** de Antigravity:
- **Parámetros (`Args`):**
  - `spec_id` *(ej. `"spec-010"`)*
  - `spec_path` *(ej. `"specs/spec 010/010-estabilizacion-funcional-pos.spec.md"`)*
  - `feature_goal` *(texto opcional complementario)*
  - `dry_run` *(booleano, por defecto `true`: genera y valida `dag.json` sin lanzar workers que editen código)*
  - `workspace_mode` *(`"branch"` por defecto para aislar ediciones paralelas, o `"inherit"`)*
- **Fases que ejecuta:**
  1. `1. Orchestrator + Planner`: invoca un agente lector que genera el JSON validado con `DAG_SCHEMA`, calcula las ondas con `compute_waves()` y persiste `.agents/harness/runs/<spec_id>/dag.json`.
  2. Si `dry_run == True`: termina mostrando el mapa de ondas y la ruta de `dag.json`.
  3. Si `dry_run == False`: recorre cada onda lanzando `parallel(wave, run_worker)` con `WORKER_RESULT_SCHEMA` (cada worker respeta `ownedPaths`, corre sus `verifyCommands` y devuelve `patch` unificado), ejecuta `verify_gate.ps1 -Gate full -Json` y cierra con un agente `QA & Code Reviewer` (`REVIEW_SCHEMA`).

### 4.6 `.agents/skills/spec-orchestrator/SKILL.md`
Es la **skill descubierta automáticamente** por Antigravity. Cuando dices *"trabaja con el harness / usa spec-orchestrator"*, el agente la lee y sigue el procedimiento oficial (compatible tanto con `run_workflow`/subagentes en Antigravity como con `orchestration`/worktrees en Orca).

---

## 5. Guía Paso a Paso de Uso (Manual y Automático)

### Paso 0: Verificar en qué rama estás
Antes de empezar cualquier tarea, asegúrate de estar en `developer` (nunca en `main`):
```powershell
git branch
```

### Paso 1: Tener lista la Spec (`spec`, `plan`, `tasks`)
Cada mejora parte de su carpeta en `specs/spec NNN/` (por ejemplo, `specs/spec 010/`):
- `NNN-nombre.spec.md` (qué y por qué)
- `NNN-nombre.plan.md` (cómo se implementa por capas)
- `NNN-nombre.tasks.md` (checklist de tareas)

---

### Escenario A: Modo Automático con el Agente (Recomendado para Specs completas)

1. **Primero haz un simulacro (`dry_run: true`)** pidiéndole al agente:
   > *"Usa `spec-orchestrator` y ejecuta `.agents/harness/workflows/spec_orchestrator.py` sobre la `spec 010` con `dry_run: true`."*
   - Esto crea `.agents/harness/runs/spec-010/dag.json` sin editar código, para que revises qué hará cada worker y en qué orden.
2. **Inspecciona el DAG generado en tu terminal (opcional):**
   ```powershell
   python .agents/harness/scripts/dag_runner.py plan .agents/harness/runs/spec-010/dag.json
   ```
3. **Ejecuta la implementación (`dry_run: false`):**
   > *"Apruebo el DAG de `spec-010`. Ejecuta el workflow con `dry_run: false`."*
4. **Integra y verifica:**
   - Si los workers corrieron en `workspace="branch"`, el integrador aplica los parches sobre `developer` (o mergea ramas si se usó Orca) y actualiza las tareas en `dag.json`.
   - Se corre el QA Gate completo antes de abrir el PR.

---

### Escenario B: Modo Manual / Asistido por Terminal (Ideal si quieres control total paso a paso)

1. **Crear o copiar tu `dag.json` desde la plantilla:**
   ```powershell
   New-Item -ItemType Directory -Force ".agents\harness\runs\spec-010"
   Copy-Item ".agents\harness\templates\dag.template.json" ".agents\harness\runs\spec-010\dag.json"
   ```
2. **Validar que no haya errores ni ciclos:**
   ```powershell
   python .agents/harness/scripts/dag_runner.py validate .agents/harness/runs/spec-010/dag.json
   ```
3. **Ver las ondas de trabajo y qué tareas están listas ahora mismo:**
   ```powershell
   python .agents/harness/scripts/dag_runner.py plan .agents/harness/runs/spec-010/dag.json
   python .agents/harness/scripts/dag_runner.py next .agents/harness/runs/spec-010/dag.json
   ```
4. **Ir marcando tareas conforme avanzas (tú o el agente):**
   ```powershell
   python .agents/harness/scripts/dag_runner.py update .agents/harness/runs/spec-010/dag.json T-001 in_progress
   python .agents/harness/scripts/dag_runner.py update .agents/harness/runs/spec-010/dag.json T-001 done --notes "DTO y tests OK"
   ```
5. **Correr el semáforo de calidad rápido durante el desarrollo:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File .agents/harness/scripts/verify_gate.ps1 -Gate quick
   ```
6. **Correr el semáforo completo antes de hacer Pull Request a `main`:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File .agents/harness/scripts/verify_gate.ps1 -Gate full
   ```
7. **Subir `developer` y crear el Pull Request hacia `main`:**
   ```powershell
   git push origin developer
   gh pr create --base main --head developer --title "feat(spec-010): estabilizacion funcional y POS" --body-file .agents/harness/templates/pr-body.template.md
   ```

---

## 6. Cómo Reutilizar este Harness en Otros Proyectos

El harness está desacoplado de Dunamis Makeup. Para llevarlo a otro repositorio:
1. Copia la carpeta `.agents/` completa al nuevo proyecto.
2. Edita **únicamente** `.agents/harness/config.json`:
   - Cambia `project.name`, `integrationBranch`, `releaseBranch`, `constitutionPath` y `rulesPath`.
   - Adapta `workers` según tu stack (por ejemplo, `python`/`fastapi` o `node`/`react`).
   - Adapta `gates.quick` y `gates.full` con tus comandos reales de lint, build y test.
3. No necesitas tocar `dag_runner.py`, `pre_tool_guard.py`, `stop_gate.py` ni `verify_gate.ps1`.

---

## 7. Recomendaciones Prácticas de Uso

1. **Empieza siempre con `dry_run: true` en specs nuevas:** cuesta segundos y evita que tres workers paralelos trabajen sobre una descomposición mal planteada.
2. **Mantén `ownedPaths` estrictamente disjuntos en la misma onda:** si dos tareas de la Onda 1 tocan el mismo archivo (por ejemplo `types/index.ts`), pon una como `dependsOn` de la otra para evitar conflictos de fusión.
3. **Usa `-Gate quick` al iterar y `-Gate full` al cerrar:** `-Gate quick` tarda ~6 s (lint + vite build + maven compile), mientras `-Gate full` tarda ~40–45 s porque corre los 209 tests Java + tests frontend.
4. **No commitees archivos temporales en `.agents/harness/runs/` si no los necesitas en Git**, o mantenlos únicamente como bitácora si quieres trazabilidad histórica por Spec (si prefieres ignorarlos, añade `.agents/harness/runs/` al `.gitignore`).
5. **Ten en cuenta el estado actual de `spec 010` al correr `-Gate full`:** actualmente `npm --prefix frontend test` falla 1 de 23 pruebas en `demoStore.test.ts:307` (fallo preexistente documentado en la auditoría), por lo que `-Gate full` marcará `RECHAZADO` hasta implementar la **Spec 010**. Mientras tanto, usa `-Gate quick` o `.\mvnw.cmd test` para validar el backend.
6. **Al crear o editar archivos en `specs/` con hooks activos:** el hook `PreToolUse` devuelve `ask` para proteger la inmutabilidad de las specs. Si vas a crear varios archivos dentro de `specs/` (`.spec.md`, `.plan.md`, `.tasks.md`), créalos de forma secuencial o confirma cada solicitud para evitar condiciones de carrera con carpetas recién creadas.

---

## 8. Posibles Cambios y Mejoras Futuras (En Función del Proyecto)

Basado en el funcionamiento real observado en **Dunamis Makeup**, estas son las mejoras de mayor valor para evolucionar el harness:

### Prioridad Alta (Impacto Inmediato en el Flujo)
1. **Alinear la rama oficial en `AGENTS.md`:**
   - [AGENTS.md](file:///C:/Users/Dilan/Documents/workSpace/JAVA/Dunamis%20Makeup/AGENTS.md#L27) sigue citando la rama `intregacion-sdd`, mientras que el repositorio, `config.json` y el flujo real operan sobre `developer`. Actualizar `AGENTS.md` a `developer` elimina ambigüedad para cualquier agente futuro.
2. **Aplicación automática de parches en `spec_orchestrator.py`:**
   - Hoy, cuando `spec_orchestrator.py` corre workers paralelos con `workspace="branch"`, cada worker retorna su `patch` en JSON, pero hace falta integrarlos manualmente en `developer`. Se puede añadir una fase intermedia `Integración en developer` que aplique los parches limpios con `git apply --check` / `git apply`, actualice `dag.json` con `dag_runner.py update` y reporte conflictos si ocurrieran.
3. **Hardening de `verify_gate.ps1` (evitar `Invoke-Expression`):**
   - Cambiar `Invoke-Expression $item.cmd` en `verify_gate.ps1` por ejecución estructurada con `cmd.exe /c $item.cmd` o `Start-Process` para evitar evaluación de expresiones PowerShell inesperadas al reutilizar `config.json` en otros repositorios.

### Prioridad Media (Ergonomía, CI/CD y Portabilidad)
4. **Versión Linux/macOS (`verify_gate.sh`) y GitHub Actions CI:**
   - Los scripts Python (`dag_runner.py`, `pre_tool_guard.py`, `stop_gate.py`) ya son multiplataforma, pero `verify_gate.ps1` depende de PowerShell. Añadir `verify_gate.sh` y un workflow `.github/workflows/ci.yml` que ejecute el gate completo automáticamente en cada PR hacia `developer` y `main` cerraría el ciclo profesionalmente.
5. **Hook `SessionStart` para contexto automático al iniciar chat:**
   - Agregar un evento `SessionStart` en `.agents/hooks.json` que informe en el arranque: rama actual, si existen `dag.json` pendientes en `.agents/harness/runs/` y recordatorio de los endpoints/puertos del proyecto.
6. **Reporte persistente del Gate (`gate-report.json` / `summary.md`):**
   - Guardar la salida de `verify_gate.ps1 -Json` dentro de `.agents/harness/runs/<spec-id>/` para adjuntar evidencia verificable en el cuerpo del Pull Request hacia `main`.

### Prioridad Evolutiva (Escalamiento del Proyecto)
7. **Timeout adaptativo y caché selectiva en `stop_gate.py`:**
   - En máquinas con compilación fría, `.\mvnw.cmd test-compile -q` puede superar los `25s` configurados en `stop_gate.py` (`30s` en `hooks.json`). Aumentar el margen (ej. `45s`–`60s`) y usar `-T 1C` en Maven agiliza el feedback sin cortar falsamente por timeout.
8. **Validación de `ownedPaths` en tiempo real por worker:**
   - Extender `pre_tool_guard.py` para leer una variable de entorno opcional `HARNESS_ALLOWED_PATHS` (inyectada al lanzar un worker de Backend o Frontend) y bloquear de forma determinista cualquier edición fuera de su dominio durante la ejecución de ondas paralelas.
9. **Integración con Playwright / Testcontainers (cuando se adopte E2E):**
   - Añadir un cuarto preset en `config.json` (`gates.e2e`) para ejecutar pruebas de extremo a extremo contra un backend real antes de liberar versiones mayores a `main`.
