#!/usr/bin/env python3
"""
Antigravity Stop Verification Gate.
Cuando se modificó código de aplicación (src/ o frontend/src/), ejecuta chequeos rápidos
(oxlint en frontend y test-compile en backend) antes de permitir cerrar el turno.
Respeta continuationActive para evitar bucles infinitos y nunca bloquea charlas sin cambios de código.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path


def changed_files(cwd: Path) -> list[str]:
    try:
        res = subprocess.run(
            ["git", "status", "--porcelain"],
            cwd=str(cwd),
            capture_output=True,
            text=True,
            timeout=10,
        )
        if res.returncode != 0:
            return []
        files = []
        for line in res.stdout.splitlines():
            if len(line) > 3:
                files.append(line[3:].strip().replace("\\", "/"))
        return files
    except Exception:
        return []


def run_check(cmd: str, cwd: Path, timeout: int = 25) -> tuple[bool, str]:
    try:
        res = subprocess.run(
            cmd,
            cwd=str(cwd),
            capture_output=True,
            text=True,
            timeout=timeout,
            shell=True,
        )
        output = (res.stdout + "\n" + res.stderr).strip()
        return res.returncode == 0, output[-800:]
    except Exception as exc:
        return False, str(exc)


def main() -> int:
    try:
        payload = json.loads(sys.stdin.read() or "{}")
    except Exception:
        print("{}")
        return 0

    if payload.get("continuationActive"):
        print("{}")
        return 0

    if payload.get("terminationReason") not in {None, "", "NO_TOOL_CALL"}:
        print("{}")
        return 0

    cwd = Path(payload.get("cwd") or Path(__file__).resolve().parents[3])
    files = changed_files(cwd)

    frontend_changed = any(f.startswith("frontend/src/") or f == "frontend/package.json" for f in files)
    backend_changed = any(f.startswith("src/") or f == "pom.xml" for f in files)

    if not frontend_changed and not backend_changed:
        print("{}")
        return 0

    failures: list[str] = []

    if frontend_changed:
        ok, out = run_check("npm --prefix frontend run lint", cwd, timeout=20)
        if not ok:
            failures.append(f"Frontend lint falló:\n{out}")

    if backend_changed:
        ok, out = run_check(".\\mvnw.cmd test-compile -q", cwd, timeout=25)
        if not ok:
            failures.append(f"Backend test-compile falló:\n{out}")

    if failures:
        print(json.dumps({
            "decision": "continue",
            "reason": (
                "Harness Stop Gate detectó errores en las verificaciones automáticas obligatorias (AGENTS.md). "
                "Corrige antes de finalizar:\n\n" + "\n\n".join(failures)
            ),
        }, ensure_ascii=False))
        return 0

    print("{}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
