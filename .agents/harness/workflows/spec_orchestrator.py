"""
Workflow ejecutable con `run_workflow` para orquestación Spec-Driven con DAG y Workers:
SPEC -> ORCHESTRATOR + PLANNER -> TASKS + DAG -> Workers (Backend, Frontend, QA) -> QA + REVIEW -> developer -> PR a main.

Args esperados:
- spec_id: str (ej. "spec-010")
- spec_path: str (ruta relativa a la spec, ej. "specs/spec 010/010-estabilizacion.spec.md")
- feature_goal: str (resumen objetivo si la spec es nueva o complementaria)
- dry_run: bool (si es true, genera y valida el DAG sin ejecutar workers de edición)
- workspace_mode: str ("branch" | "inherit", por defecto "branch" para edición paralela segura)
"""

import json
from pathlib import Path

workspace_root = Path(WORKSPACES[0]) if WORKSPACES else Path.cwd()
config_file = workspace_root / ".agents" / "harness" / "config.json"
config = json.loads(config_file.read_text(encoding="utf-8"))

spec_id = args.get("spec_id", "spec-custom")
spec_path = args.get("spec_path", "")
feature_goal = args.get("feature_goal", "")
dry_run = bool(args.get("dry_run", True))
workspace_mode = args.get("workspace_mode", "branch")

runs_dir = workspace_root / config["project"]["runsDir"] / spec_id
runs_dir.mkdir(parents=True, exist_ok=True)
dag_file = runs_dir / "dag.json"

DAG_SCHEMA = {
    "type": "object",
    "required": ["specId", "title", "tasks"],
    "properties": {
        "specId": {"type": "string"},
        "title": {"type": "string"},
        "specPath": {"type": "string"},
        "integrationBranch": {"type": "string"},
        "targetReleaseBranch": {"type": "string"},
        "tasks": {
            "type": "array",
            "minItems": 1,
            "items": {
                "type": "object",
                "required": ["id", "title", "worker", "dependsOn", "ownedPaths", "acceptanceCriteria"],
                "properties": {
                    "id": {"type": "string"},
                    "title": {"type": "string"},
                    "worker": {"type": "string", "enum": ["backend", "frontend", "qa", "review"]},
                    "dependsOn": {"type": "array", "items": {"type": "string"}},
                    "ownedPaths": {"type": "array", "items": {"type": "string"}},
                    "acceptanceCriteria": {"type": "array", "items": {"type": "string"}},
                    "status": {"type": "string"},
                },
            },
        },
    },
}

WORKER_RESULT_SCHEMA = {
    "type": "object",
    "required": ["taskId", "worker", "status", "summary", "filesChanged", "patch", "verification"],
    "properties": {
        "taskId": {"type": "string"},
        "worker": {"type": "string"},
        "status": {"type": "string", "enum": ["done", "failed", "blocked"]},
        "summary": {"type": "string"},
        "filesChanged": {"type": "array", "items": {"type": "string"}},
        "patch": {"type": "string"},
        "verification": {"type": "string"},
    },
}

REVIEW_SCHEMA = {
    "type": "object",
    "required": ["approved", "findings", "readyForPr"],
    "properties": {
        "approved": {"type": "boolean"},
        "findings": {"type": "array", "items": {"type": "string"}},
        "readyForPr": {"type": "boolean"},
    },
}


def compute_waves(tasks):
    by_id = {t["id"]: t for t in tasks}
    indegree = {t["id"]: 0 for t in tasks}
    children = {t["id"]: [] for t in tasks}
    for t in tasks:
        for dep in t.get("dependsOn", []):
            indegree[t["id"]] += 1
            children[dep].append(t["id"])
    ready = sorted(tid for tid, d in indegree.items() if d == 0)
    waves = []
    seen = 0
    while ready:
        wave = [by_id[tid] for tid in ready]
        waves.append(wave)
        next_ready = []
        for tid in ready:
            seen += 1
            for ch in children[tid]:
                indegree[ch] -= 1
                if indegree[ch] == 0:
                    next_ready.append(ch)
        ready = sorted(next_ready)
    if seen != len(tasks):
        raise ValueError("El DAG generado por el Planner contiene un ciclo.")
    return waves


phase("1. Orchestrator + Planner (Análisis y DAG)")
planner_prompt = f"""
Actúa como ORCHESTRATOR + PLANNER para el proyecto {config['project']['name']}.
Lee '{config['project']['constitutionPath']}', '{config['project']['rulesPath']}' y la spec '{spec_path or 'N/A'}'.
Objetivo adicional del usuario: {feature_goal or 'Seguir estrictamente la spec.'}

Descompón el trabajo en un DAG verificable asignando cada tarea exactamente a uno de estos workers:
- 'backend': dueño exclusivo de src/main/**, src/test/**
- 'frontend': dueño exclusivo de frontend/src/**
- 'qa': validación cruzada, tests de integración/E2E y gate final (dependsOn las tareas previas)

Reglas:
1. Tareas sin dependencias mutuas deben poder correr en paralelo (ownedPaths disjuntos).
2. NO modifiques ningún archivo de código en esta fase; solo diseña el DAG.
3. Retorna JSON válido según el schema con status='pending' en cada tarea.
"""

dag_plan = await agent(
    planner_prompt,
    schema=DAG_SCHEMA,
    role=f"Orchestrator Planner ({spec_id})",
    workspace="inherit",
)
dag_plan.setdefault("integrationBranch", config["project"]["integrationBranch"])
dag_plan.setdefault("targetReleaseBranch", config["project"]["releaseBranch"])
dag_plan["status"] = "planned"

waves = compute_waves(dag_plan["tasks"])
dag_file.write_text(json.dumps(dag_plan, indent=2, ensure_ascii=False), encoding="utf-8")
log(f"DAG guardado en {dag_file} con {len(dag_plan['tasks'])} tareas en {len(waves)} onda(s).")

if dry_run:
    phase("2. Dry-Run Completado")
    log("dry_run=True: No se lanzaron workers de código. Revisa dag.json antes de ejecutar.")
    print(json.dumps({"dagPath": str(dag_file), "waves": [[t["id"] for t in w] for w in waves]}, indent=2))
else:
    all_results = []
    for wave_idx, wave in enumerate(waves, start=1):
        phase(f"2.{wave_idx}. Ejecución Onda {wave_idx} ({len(wave)} worker(s))")

        async def run_worker(task):
            worker_cfg = config["workers"].get(task["worker"], {})
            w_prompt = f"""
Eres {worker_cfg.get('title', task['worker'])} ejecutando la tarea {task['id']}: {task['title']}.
Lee '{config['project']['constitutionPath']}', '{config['project']['rulesPath']}' y '{spec_path or 'la especificación indicada'}'.

Propiedad estricta de archivos (ownedPaths): {task['ownedPaths']}
Criterios de aceptación:
{json.dumps(task['acceptanceCriteria'], indent=2, ensure_ascii=False)}

Reglas obligatorias:
1. Modifica SOLO archivos dentro de tus ownedPaths (nunca toques main ni specs/ sin permiso).
2. Ejecuta tus verificaciones locales: {worker_cfg.get('verifyCommands', [])}
3. Si trabajas en workspace aislado ('{workspace_mode}'), genera el parche unificado completo con `git diff` y devuélvelo en el campo 'patch' para que el integrador lo aplique en '{config['project']['integrationBranch']}'.
"""
            return await agent(
                w_prompt,
                schema=WORKER_RESULT_SCHEMA,
                role=f"{task['worker'].upper()} - {task['id']}",
                workspace=workspace_mode,
            )

        wave_results = await parallel(wave, run_worker)
        all_results.extend(wave_results)
        for res in wave_results:
            log(f"[{res['taskId']}] ({res['worker']}) -> {res['status']}: {res['summary']}")

    phase("3. QA + Review Gate & Integración")
    gate_output = await call_tool(
        "run_command",
        CommandLine="powershell -ExecutionPolicy Bypass -File .agents/harness/scripts/verify_gate.ps1 -Gate full -Json",
        WaitMsBeforeAsync=10000,
        toolSummary="Run full harness QA gate",
    )

    review = await agent(
        f"""
Actúa como QA + REVIEWER final antes de integrar en '{config['project']['integrationBranch']}' y preparar PR a '{config['project']['releaseBranch']}'.
Resultados de workers:
{json.dumps(all_results, indent=2, ensure_ascii=False)}

Salida del QA Gate automático:
{gate_output}

Evalúa cumplimiento de la Constitución, calidad de código, seguridad y tests.
""",
        schema=REVIEW_SCHEMA,
        role="QA & Code Reviewer",
        workspace="inherit",
    )
    log(f"QA Review approved={review['approved']}, readyForPr={review['readyForPr']}")
    print(json.dumps({"dagPath": str(dag_file), "results": all_results, "review": review}, indent=2, ensure_ascii=False))
