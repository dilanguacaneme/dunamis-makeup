#!/usr/bin/env python3
"""
Motor determinista de DAG para el Harness SDD (Spec -> Planner -> Tasks + DAG -> Workers -> QA).
Valida aciclicidad (Kahn's algorithm), calcula ondas de ejecución paralela,
detecta tareas listas según dependencias y gestiona estado persistente.
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import deque
from pathlib import Path
from typing import Any

VALID_WORKERS = {"backend", "frontend", "qa", "review", "planner", "docs"}
VALID_STATUSES = {"pending", "in_progress", "done", "failed", "blocked", "skipped"}


def load_dag(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    if not isinstance(data, dict) or not isinstance(data.get("tasks"), list):
        raise ValueError("El archivo DAG debe ser un objeto JSON con una lista 'tasks'.")
    return data


def save_dag(path: Path, data: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=2, ensure_ascii=False)
        fh.write("\n")


def compute_waves(dag: dict[str, Any]) -> list[list[dict[str, Any]]]:
    tasks: list[dict[str, Any]] = dag["tasks"]
    by_id: dict[str, dict[str, Any]] = {}

    for task in tasks:
        tid = task.get("id")
        if not tid or not isinstance(tid, str):
            raise ValueError("Cada tarea debe tener un 'id' string no vacío.")
        if tid in by_id:
            raise ValueError(f"ID de tarea duplicado en el DAG: '{tid}'.")
        worker = task.get("worker", "")
        if worker not in VALID_WORKERS:
            raise ValueError(f"Tarea '{tid}' tiene worker inválido '{worker}'. Válidos: {sorted(VALID_WORKERS)}.")
        status = task.get("status", "pending")
        if status not in VALID_STATUSES:
            raise ValueError(f"Tarea '{tid}' tiene estado inválido '{status}'.")
        by_id[tid] = task

    indegree: dict[str, int] = {tid: 0 for tid in by_id}
    dependents: dict[str, list[str]] = {tid: [] for tid in by_id}

    for tid, task in by_id.items():
        deps = task.get("dependsOn") or []
        if not isinstance(deps, list):
            raise ValueError(f"Tarea '{tid}' debe definir 'dependsOn' como lista.")
        for dep in deps:
            if dep not in by_id:
                raise ValueError(f"Tarea '{tid}' depende de '{dep}', que no existe en el DAG.")
            if dep == tid:
                raise ValueError(f"Auto-dependencia detectada en tarea '{tid}'.")
            indegree[tid] += 1
            dependents[dep].append(tid)

    # Kahn's algorithm grouped by waves (topological levels)
    queue: deque[str] = deque(sorted(tid for tid, deg in indegree.items() if deg == 0))
    waves: list[list[dict[str, Any]]] = []
    visited = 0

    while queue:
        wave_size = len(queue)
        current_wave: list[dict[str, Any]] = []
        next_ready: list[str] = []
        for _ in range(wave_size):
            tid = queue.popleft()
            visited += 1
            current_wave.append(by_id[tid])
            for child in dependents[tid]:
                indegree[child] -= 1
                if indegree[child] == 0:
                    next_ready.append(child)
        for child in sorted(next_ready):
            queue.append(child)
        waves.append(current_wave)

    if visited != len(by_id):
        cyclic = sorted(tid for tid, deg in indegree.items() if deg > 0)
        raise ValueError(f"Ciclo detectado en el DAG involucrando tareas: {cyclic}.")

    return waves


def ready_tasks(dag: dict[str, Any]) -> list[dict[str, Any]]:
    by_id = {t["id"]: t for t in dag["tasks"]}
    ready: list[dict[str, Any]] = []
    for task in dag["tasks"]:
        if task.get("status", "pending") != "pending":
            continue
        deps = task.get("dependsOn") or []
        if all(by_id[d].get("status") in {"done", "skipped"} for d in deps):
            ready.append(task)
    return ready


def cmd_validate(args: argparse.Namespace) -> int:
    dag = load_dag(Path(args.dag))
    waves = compute_waves(dag)
    print(json.dumps({
        "valid": True,
        "specId": dag.get("specId"),
        "taskCount": len(dag["tasks"]),
        "waveCount": len(waves),
    }, ensure_ascii=False))
    return 0


def cmd_plan(args: argparse.Namespace) -> int:
    dag = load_dag(Path(args.dag))
    waves = compute_waves(dag)
    lines = [
        f"# Plan DAG — {dag.get('specId', 'sin-id')}: {dag.get('title', '')}".strip(),
        f"- Rama integración: `{dag.get('integrationBranch', 'developer')}` -> PR a `{dag.get('targetReleaseBranch', 'main')}`",
        "",
    ]
    for idx, wave in enumerate(waves, start=1):
        lines.append(f"## Onda {idx} ({'Paralela' if len(wave) > 1 else 'Secuencial'})")
        for t in wave:
            deps = ", ".join(t.get("dependsOn") or []) or "ninguna"
            lines.append(f"- **[{t.get('status', 'pending')}] {t['id']}** (`{t['worker']}`): {t['title']} _(deps: {deps})_")
        lines.append("")
    print("\n".join(lines))
    return 0


def cmd_next(args: argparse.Namespace) -> int:
    dag = load_dag(Path(args.dag))
    compute_waves(dag)
    nxt = ready_tasks(dag)
    print(json.dumps({
        "readyCount": len(nxt),
        "tasks": nxt,
    }, indent=2, ensure_ascii=False))
    return 0


def cmd_update(args: argparse.Namespace) -> int:
    path = Path(args.dag)
    dag = load_dag(path)
    compute_waves(dag)
    if args.status not in VALID_STATUSES:
        raise ValueError(f"Estado inválido '{args.status}'. Válidos: {sorted(VALID_STATUSES)}.")
    found = False
    for task in dag["tasks"]:
        if task["id"] == args.task_id:
            task["status"] = args.status
            if args.notes:
                task["notes"] = args.notes
            found = True
            break
    if not found:
        raise ValueError(f"No existe la tarea '{args.task_id}' en {path}.")
    all_done = all(t.get("status") in {"done", "skipped"} for t in dag["tasks"])
    any_failed = any(t.get("status") == "failed" for t in dag["tasks"])
    dag["status"] = "failed" if any_failed else ("completed" if all_done else "in_progress")
    save_dag(path, dag)
    print(json.dumps({"updated": args.task_id, "status": args.status, "dagStatus": dag["status"]}, ensure_ascii=False))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Validador y gestor de DAG para Specs.")
    sub = parser.add_subparsers(dest="command", required=True)

    p_val = sub.add_parser("validate", help="Valida que el JSON sea un DAG sin ciclos.")
    p_val.add_argument("dag", help="Ruta al archivo dag.json")
    p_val.set_defaults(func=cmd_validate)

    p_plan = sub.add_parser("plan", help="Muestra las ondas topológicas del DAG en Markdown.")
    p_plan.add_argument("dag", help="Ruta al archivo dag.json")
    p_plan.set_defaults(func=cmd_plan)

    p_next = sub.add_parser("next", help="Lista tareas pendientes listas para ejecución paralela.")
    p_next.add_argument("dag", help="Ruta al archivo dag.json")
    p_next.set_defaults(func=cmd_next)

    p_upd = sub.add_parser("update", help="Actualiza el estado de una tarea en el DAG.")
    p_upd.add_argument("dag", help="Ruta al archivo dag.json")
    p_upd.add_argument("task_id", help="ID de la tarea (ej. T-001)")
    p_upd.add_argument("status", help="Nuevo estado")
    p_upd.add_argument("--notes", default="", help="Notas opcionales de cierre o error")
    p_upd.set_defaults(func=cmd_update)

    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    try:
        return args.func(args)
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"valid": False, "error": str(exc)}, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
