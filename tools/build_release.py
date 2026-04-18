import json
import shutil
from pathlib import Path
from typing import Iterable


PROJECT_NAME = "linuxdo-auto-read-lite"
ROOT_FILES = [
    ".dockerignore",
    ".env.example",
    "docker-compose.yml",
    "Dockerfile",
    "README.md",
    "package.json",
    "package-lock.json",
    "tsconfig.json",
]
DIRECTORIES = ["src", "tools"]
IGNORE_PATTERNS = shutil.ignore_patterns("__pycache__", "*.pyc", "*.pyo")


def load_version(lite_root: Path) -> str:
    package_json = json.loads((lite_root / "package.json").read_text(encoding="utf-8"))
    version = str(package_json.get("version", "")).strip()
    if not version:
        raise ValueError("lite/package.json is missing a version")
    return version


def release_dir_name(version: str) -> str:
    return f"{PROJECT_NAME}-v{version}"


def safe_remove_tree(target: Path, allowed_root: Path):
    resolved_target = target.resolve()
    resolved_root = allowed_root.resolve()
    if resolved_target == resolved_root:
        raise ValueError("Refusing to delete the release root itself")
    if resolved_root not in resolved_target.parents:
        raise ValueError(f"Refusing to delete {resolved_target} outside {resolved_root}")
    if target.exists():
        shutil.rmtree(target)


def ensure_required_inputs(lite_root: Path, required_paths: Iterable[str]):
    missing = [relative for relative in required_paths if not (lite_root / relative).exists()]
    if missing:
        raise FileNotFoundError(f"Missing required lite release inputs: {', '.join(missing)}")


def copy_release_tree(lite_root: Path, target_dir: Path):
    for relative in ROOT_FILES:
        source = lite_root / relative
        destination = target_dir / relative
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, destination)

    for directory in DIRECTORIES:
        source_dir = lite_root / directory
        destination_dir = target_dir / directory
        shutil.copytree(source_dir, destination_dir, dirs_exist_ok=True, ignore=IGNORE_PATTERNS)

    (target_dir / "data").mkdir(parents=True, exist_ok=True)
    (target_dir / "secrets").mkdir(parents=True, exist_ok=True)
    (target_dir / "data" / ".gitkeep").write_text("", encoding="utf-8")
    (target_dir / "secrets" / ".gitkeep").write_text("", encoding="utf-8")


def build_release(*, lite_root: Path | None = None, release_root: Path | None = None) -> dict[str, str]:
    lite_root = (lite_root or Path(__file__).resolve().parents[1]).resolve()
    release_root = (release_root or lite_root.parent / "release").resolve()

    ensure_required_inputs(lite_root, [*ROOT_FILES, *DIRECTORIES])

    version = load_version(lite_root)
    target_dir = release_root / release_dir_name(version)
    zip_base = release_root / release_dir_name(version)
    zip_path = release_root / f"{release_dir_name(version)}.zip"

    release_root.mkdir(parents=True, exist_ok=True)
    safe_remove_tree(target_dir, release_root)
    if zip_path.exists():
        zip_path.unlink()

    copy_release_tree(lite_root, target_dir)
    shutil.make_archive(str(zip_base), "zip", root_dir=release_root, base_dir=target_dir.name)

    return {
        "version": version,
        "release_dir": str(target_dir),
        "zip_path": str(zip_path),
    }


def main() -> int:
    result = build_release()
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
