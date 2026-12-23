# Sprite Arena

First-person arena where animated 2.5D sprites wander around, to show them off in motion

See [docs/brief.md](docs/brief.md) for how the creatures behave and why.

## Play

```bash
uv run sprite-arena
```

It shows every animated model in the `runs/` folder of a `sprite-bench` checkout beside this
one.

| Control | Does |
| --- | --- |
| W A S D | walk |
| Mouse, or left and right arrows | look around |
| Shift | run |
| Esc | quit |

| To change | Add |
| --- | --- |
| Which models | `--models anim-demon-3,anim-floater` |
| How many creatures | `--count 30` |
| Where models come from | `--runs path/to/runs` |

`python scripts/e2e.py tests/test_game.py` plays the real models without a window and leaves
a picture in `logs/arena.png`.

Generated from [devkit](https://github.com/alexandrec90/devkit)'s project
template. The agent harness in `scripts/hooks/` is vendored from there — see
`CLAUDE.md`, "Vendored agent harness".

## Quick start

```bash
cp .env.example .env          # then fill in the placeholders
uv sync --all-extras          # creates .venv from the committed uv.lock
# no uv? pip install -e ".[dev]" works, but resolves fresh instead of from the lock
pytest
```

From devkit's checkout, `python scripts/devkit_project.py --project sprite-arena <action>`
runs any shared action here (`--help` names them), with its failure kept under `logs/`.


## Layout

```text
sprite_arena/                  application code
tests/                tests
scripts/                 project scripts (Python, each with tests)
scripts/hooks/           vendored agent harness — edit upstream in devkit
.devkit.toml      the per-project harness seam (NOT vendored)
```

## CI

`.github/workflows/pr-gate.yml` runs lint, tests, and the harness drift check on
every PR. The drift check is only meaningful when it can see devkit — if it prints
"nothing to do (skipping)", the gate is inert and the wiring needs fixing. Locally,
where `DEVKIT_DIR` is usually unset, `pre-commit run devkit-drift --all-files` is the
same check against the devkit rev pinned in `.pre-commit-config.yaml`.

`.github/dependabot.yml` opens weekly dependency PRs, and
`.github/workflows/dependabot-automerge.yml` merges every one of them once the gate
passes, majors included: the gate is the review, so keep it covering what you care
about. To hold one bump back, close it or comment `@dependabot ignore this major
version`: a removed `automerge` label comes back on Dependabot's next rebase.

That auto-merge workflow is **vendored** from devkit, so `sync-devkit.py --check`
compares it byte-for-byte and editing it here shows up as drift. Keep the gate's title
`PR Gate`: the auto-merge workflow waits on it by name, and a rename makes the merge job
inert without turning anything red.

`.github/actions/setup-python-env/` is **yours**, by contrast. devkit shipped it through
that same channel for one release and pulled it back out when two projects turned out to
install in ways `uv sync` cannot express, so it now arrives from `templates/` as a
one-shot copy: nothing compares it, and rewriting its steps to match how this project
installs is the supported move rather than drift. What owning it costs is the other
direction — later devkit fixes to that file never reach here.
