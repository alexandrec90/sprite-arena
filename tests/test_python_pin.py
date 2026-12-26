"""Every Python version `.github/` writes out is the one `.devkit.toml` pins.

`test_ci_tier.py` compares the running interpreter with the pin, but only on the default
branch, after a merge. This reads the files, so a half-moved pin fails before one.
"""

import re
import tomllib
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
SETUP_ACTION = REPO_ROOT / ".github" / "actions" / "setup-python-env" / "action.yml"
# A literal only: `${{ ... }}` is read from the pin or passed in by a caller.
WORKFLOW_VERSION = re.compile(r"""^\s*python-version:\s*["']?(\d[\w.]*)""", re.MULTILINE)
ACTION_DEFAULT = re.compile(r"""^\s*default:\s*["']?(\d[\w.]*)""", re.MULTILINE)


def pinned() -> str:
    manifest = tomllib.loads((REPO_ROOT / ".devkit.toml").read_text(encoding="utf-8"))
    return manifest["python"]["version"]


def test_every_workflow_runs_the_pinned_python():
    found = {
        path.name: set(WORKFLOW_VERSION.findall(path.read_text(encoding="utf-8")))
        for path in (REPO_ROOT / ".github" / "workflows").glob("*.yml")
    }
    named = {name: versions for name, versions in found.items() if versions}
    assert "pr-gate.yml" in named, "the pattern no longer finds the gate's own version"
    assert named == {name: {pinned()} for name in named}


def test_the_setup_actions_default_is_the_pinned_python():
    assert ACTION_DEFAULT.findall(SETUP_ACTION.read_text(encoding="utf-8")) == [pinned()]
