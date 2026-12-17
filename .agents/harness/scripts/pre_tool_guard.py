#!/usr/bin/env python3
"""
Antigravity PreToolUse Guard Hook.
Lee el evento JSON desde stdin y aplica guardrails configurables desde .agents/harness/config.json:
1. Protege ramas protegidas (main/master) contra checkout, commit/merge directo o push directo/forzado.
2. Bloquea comandos destructivos (git reset --hard, git push --force).
3. Solicita confirmación explícita ('ask') antes de editar specs/, pom.xml o package.json.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path


def load_config(repo_root: Path) -> dict:
    cfg_path = repo_root / ".agents" / "harness" / "config.json"
    if cfg_path.exists():
        try:
            return json.loads(cfg_path.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def current_git_branch(cwd: Path) -> str:
    try:
        res = subprocess.run(
            ["git", "rev-parse", "--abbrev-ref", "HEAD"],
            cwd=str(cwd),
            capture_output=True,
            text=True,
            timeout=5,
        )
        if res.returncode == 0:
            return res.stdout.strip()
    except Exception:
        pass
    return ""


def normalize_rel_path(raw_path: str, cwd: Path) -> str:
    if not raw_path:
        return ""
    p = Path(raw_path)
    try:
        if p.is_absolute():
            rel = p.resolve().relative_to(cwd.resolve())
            return rel.as_posix()
    except Exception:
        pass
    return raw_path.replace("\\", "/").lstrip("./")


def evaluate_command(cmd: str, cfg: dict, cwd: Path) -> dict | None:
    guardrails = cfg.get("guardrails", {})
    project = cfg.get("project", {})
    protected = project.get("protectedBranches", ["main", "master"])
    lowered = cmd.lower()

    # 1. Comandos destructivos bloqueados
    for pattern in guardrails.get("blockedCommands", []):
        if pattern.lower() in lowered:
            return {
                "decision": "deny",
                "reason": f"Harness Guardrail: comando destructivo '{pattern}' bloqueado por política del proyecto.",
            }

    # 2. Proteger checkout/switch hacia ramas protegidas
    if guardrails.get("protectReleaseBranchCheckout", True):
        for branch in protected:
            if re.search(rf"\bgit\s+(checkout|switch)\s+.*\b{re.escape(branch.lower())}\b", lowered):
                return {
                    "decision": "deny",
                    "reason": (
                        f"Harness Guardrail: prohibido cambiar directamente a la rama '{branch}'. "
                        f"Trabaja sobre '{project.get('integrationBranch', 'developer')}' y usa PR."
                    ),
                }

    # 3. Proteger git commit directo si ya estamos parados en rama protegida
    branch_now = current_git_branch(cwd)
    if branch_now in protected and re.search(r"\bgit\s+(commit|merge|rebase|cherry-pick)\b", lowered):
        return {
            "decision": "deny",
            "reason": (
                f"Harness Guardrail: la rama actual es '{branch_now}' (protegida). "
                f"Cambia a '{project.get('integrationBranch', 'developer')}' antes de confirmar cambios."
            ),
        }

    # 4. Proteger push directo a rama protegida (permitiendo 'gh pr create --base main')
    if guardrails.get("protectReleaseBranchDirectPush", True):
        for branch in protected:
            if re.search(rf"\bgit\s+push\b.*\b{re.escape(branch.lower())}\b", lowered):
                return {
                    "decision": "deny",
                    "reason": (
                        f"Harness Guardrail: prohibido hacer 'git push' directo a '{branch}'. "
                        f"Integra en '{project.get('integrationBranch', 'developer')}' y abre un Pull Request (gh pr create --base {branch})."
                    ),
                }

    # 5. Solicitar confirmación al abrir un PR hacia main
    if re.search(r"\bgh\s+pr\s+create\b", lowered):
        return {
            "decision": "ask",
            "reason": "Se va a crear un Pull Request en GitHub. Confirma tras verificar que el QA/Review Gate pasó.",
        }

    return None


def evaluate_file_write(tool_args: dict, cfg: dict, cwd: Path) -> dict | None:
    raw_path = tool_args.get("Path") or tool_args.get("path") or ""
    rel_path = normalize_rel_path(str(raw_path), cwd)
    confirm_paths = cfg.get("guardrails", {}).get("confirmPaths", ["specs/", "pom.xml", "frontend/package.json"])

    for protected_prefix in confirm_paths:
        norm_prefix = protected_prefix.replace("\\", "/")
        if norm_prefix.endswith("/") and (rel_path.startswith(norm_prefix) or f"/{norm_prefix}" in f"/{rel_path}"):
            return {
                "decision": "ask",
                "reason": (
                    f"Harness Guardrail (AGENTS.md #3): '{rel_path}' está dentro de '{norm_prefix}'. "
                    "Confirma solo si el usuario solicitó explícitamente crear o modificar esta spec."
                ),
            }
        if not norm_prefix.endswith("/") and rel_path.endswith(norm_prefix):
            return {
                "decision": "ask",
                "reason": (
                    f"Harness Guardrail (AGENTS.md #4): '{rel_path}' gestiona dependencias del proyecto. "
                    "Confirma que el cambio está justificado y aprobado."
                ),
            }
    return None


def main() -> int:
    try:
        payload = json.loads(sys.stdin.read() or "{}")
    except Exception:
        print(json.dumps({"decision": "allow"}))
        return 0

    cwd = Path(payload.get("cwd") or Path(__file__).resolve().parents[3])
    cfg = load_config(cwd)
    tool_call = payload.get("toolCall") or {}
    tool_name = tool_call.get("name", "")
    tool_args = tool_call.get("args") or {}

    result = None
    if tool_name == "run_command":
        cmd = str(tool_args.get("CommandLine") or "")
        result = evaluate_command(cmd, cfg, cwd)
    elif tool_name in {"write_file", "edit_file"}:
        result = evaluate_file_write(tool_args, cfg, cwd)

    print(json.dumps(result or {"decision": "allow"}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
