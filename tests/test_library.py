import json

import pytest

from sprite_arena.library import BadModel, Frame, Model, find_runs, load_model, load_models


def test_a_model_loads_with_its_angles_and_times(make_model):
    model = load_model(make_model("demon", {"walk": (4, True), "death": (3, False)}))
    assert model.name == "demon"
    assert [len(f.images) for f in model.clips["walk"]] == [8] * 4
    assert [len(f.images) for f in model.clips["death"]] == [1] * 3
    assert model.timings == {"walk": (0.1,) * 4, "death": (0.1,) * 3}
    assert model.height == 30


def test_angles_are_in_order(make_model):
    model = load_model(make_model("demon", {"walk": (1, True)}))
    reds = [i.surface.get_at((10, 20)).r for i in model.clips["walk"][0].images]
    assert reds == [angle * 30 for angle in range(1, 9)]


def test_timings_are_the_seconds_of_each_frame():
    model = Model("m", {"walk": (Frame((), 0.1), Frame((), 0.3))}, 30)
    assert model.timings == {"walk": (0.1, 0.3)}


def test_an_export_without_times_gets_the_usual_one(make_model):
    model = load_model(make_model("old", {"walk": (2, True)}, ms=None))
    assert model.timings["walk"] == (0.15, 0.15)


def test_without_a_walk_it_glides_in_its_first_turning_frame(make_model):
    model = load_model(make_model("ghost", {"death": (3, False), "attack": (2, True)}))
    assert model.clips["walk"] == (model.clips["attack"][0],)


def test_without_any_turning_frame_it_uses_what_there_is(make_model):
    model = load_model(make_model("blob", {"death": (3, False)}))
    assert model.clips["walk"] == (model.clips["death"][0],)


@pytest.mark.parametrize("text", ["not json", "[]", "{}", '{"MONSA1.png": {"x": 1}}'])
def test_a_broken_listing_is_a_bad_model(make_model, text):
    folder = make_model("demon", {"walk": (1, True)})
    (folder / "sprites" / "offsets.json").write_text(text, encoding="utf-8")
    with pytest.raises(BadModel, match="demon"):
        load_model(folder)


def test_a_missing_picture_or_angle_is_a_bad_model(make_model):
    folder = make_model("demon", {"walk": (1, True)})
    (folder / "sprites" / "MONSA3.png").unlink()
    with pytest.raises(BadModel, match="demon"):
        load_model(folder)
    listing = folder / "sprites" / "offsets.json"
    offsets = json.loads(listing.read_text(encoding="utf-8"))
    del offsets["MONSA3.png"]
    listing.write_text(json.dumps(offsets), encoding="utf-8")
    with pytest.raises(BadModel, match="angles"):
        load_model(folder)


def test_load_models_reports_what_it_left_out(make_model, tmp_path):
    make_model("good", {"walk": (1, True)})
    make_model("other", {"walk": (1, True)})
    (make_model("bad", {"walk": (1, True)}) / "sprites" / "MONSA1.png").unlink()
    (tmp_path / "comparison").mkdir()
    models, problems = load_models(tmp_path)
    assert [m.name for m in models] == ["good", "other"]
    assert len(problems) == 1
    models, problems = load_models(tmp_path, ["good", "nobody"])
    assert [m.name for m in models] == ["good"]
    assert problems == ["nobody: not found"]


def test_find_runs_looks_beside_every_parent(tmp_path):
    runs = tmp_path / "sprite-bench" / "runs"
    inside = tmp_path / "arena" / "package" / "game.py"
    assert find_runs(inside) != runs
    runs.mkdir(parents=True)
    assert find_runs(inside) == runs.resolve()
