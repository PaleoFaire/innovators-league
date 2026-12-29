#!/usr/bin/env python3
"""
The predictive scores stay retired.

Until 29 Dec 2026 the daily sync wrote data/predictive_scores.js and
data/predictive_scores_auto.json. No page had loaded them since their section was removed from
app.js, but GitHub Pages serves every tracked file, so they were still published.

These tests fail if anything would publish them again: a tracked copy, a missing .gitignore line,
a workflow that makes or checks them, a writer in merge_data.py, or page code that asks for them.

Run:  python3 -m unittest scripts/tests/test_predictive_retired.py
"""
import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GONE = ("data/predictive_scores.js", "data/predictive_scores_auto.json")


def read(rel):
    return (ROOT / rel).read_text(encoding="utf-8")


def code_lines(text, comment="#"):
    """The text without whole-line comments, so a note that they are retired is not a hit."""
    return "\n".join(line for line in text.split("\n") if not line.lstrip().startswith(comment))


class FilesAreGone(unittest.TestCase):
    def test_no_copy_in_the_tree(self):
        for rel in GONE:
            self.assertFalse((ROOT / rel).exists(), f"{rel} is back in the working tree")

    def test_git_does_not_track_them(self):
        try:
            out = subprocess.run(["git", "-C", str(ROOT), "ls-files", "--", *GONE],
                                 capture_output=True, text=True, check=True).stdout.split()
        except (OSError, subprocess.CalledProcessError):
            self.skipTest("not a git checkout")
        self.assertEqual(out, [], "git tracks a predictive-score file")

    def test_gitignore_keeps_them_out(self):
        ignored = {line.strip() for line in read(".gitignore").split("\n")}
        for rel in GONE:
            self.assertIn(rel, ignored, f"{rel} is not in .gitignore, so `git add data/` would commit it")

    def test_git_agrees_they_are_ignored(self):
        try:
            out = subprocess.run(["git", "-C", str(ROOT), "check-ignore", *GONE],
                                 capture_output=True, text=True).stdout.split()
        except OSError:
            self.skipTest("git is not available")
        self.assertEqual(sorted(out), sorted(GONE))

    def test_no_other_predictive_file_in_the_data_folder(self):
        found = sorted(str(p.relative_to(ROOT)) for p in (ROOT / "data").rglob("*predictive*"))
        self.assertEqual(found, [], "a predictive-score file is back under data/")


class NothingMakesThem(unittest.TestCase):
    def test_no_workflow_runs_or_checks_them(self):
        flows = sorted((ROOT / ".github" / "workflows").glob("*.yml"))
        self.assertTrue(flows, "no workflow files found")
        for flow in flows:
            text = flow.read_text(encoding="utf-8")
            self.assertNotIn("calc_predictive_scores", text, f"{flow.name} runs the predictive-score script")
            self.assertNotIn("predictive_scores", text, f"{flow.name} names a predictive-score file")

    def test_the_workflow_template_does_not_either(self):
        text = read("scripts/workflow_updates/daily-data-sync.yml.new")
        self.assertNotIn("predictive", text.lower())

    def test_merge_data_does_not_write_them(self):
        code = code_lines(read("scripts/merge_data.py"))
        for word in ("predictive_scores", "PREDICTIVE_SCORES", "update_predictive"):
            self.assertNotIn(word, code, f"merge_data.py still has {word}")

    def test_only_the_retired_script_names_the_output(self):
        """Any other pipeline script that names the two files is a reader that expects them, or a
        writer. Tests are not part of the pipeline and are not searched."""
        output = re.compile(r"predictive_scores(_auto)?\.(js|json)\b")
        hits = []
        for path in sorted((ROOT / "scripts").rglob("*")):
            if path.suffix not in (".py", ".sh", ".js") or not path.is_file():
                continue
            rel = path.relative_to(ROOT).as_posix()
            if rel == "scripts/calc_predictive_scores.py" or rel.startswith("scripts/tests/"):
                continue
            if output.search(code_lines(path.read_text(encoding="utf-8", errors="replace"))):
                hits.append(rel)
        self.assertEqual(hits, [])

    def test_the_retired_script_says_so(self):
        self.assertIn("RETIRED 29 Dec 2026", read("scripts/calc_predictive_scores.py"))

    def test_the_health_list_does_not_wait_for_them(self):
        self.assertNotIn("predictive_scores", read("scripts/generate_data_health.py"))


class NoPageAsksForThem(unittest.TestCase):
    def pages(self):
        return sorted(ROOT.glob("*.html"))

    def test_no_page_or_script_fetches_the_files(self):
        for path in [*self.pages(), *sorted(ROOT.glob("*.js"))]:
            if path.name == "data.js":
                continue
            text = path.read_text(encoding="utf-8", errors="replace")
            self.assertNotRegex(text, r"data/predictive_scores", f"{path.name} asks for a predictive-score file")

    def test_the_loader_is_gone(self):
        for path in sorted(ROOT.glob("*.js")):
            if path.name == "data.js":
                continue
            self.assertNotIn("loadPredictiveScores", path.read_text(encoding="utf-8", errors="replace"),
                             f"{path.name} still has the loader")

    def test_no_page_has_the_section(self):
        for path in self.pages():
            text = path.read_text(encoding="utf-8", errors="replace")
            self.assertNotIn('id="predictive-content"', text, f"{path.name} has the predictive section")

    def test_data_js_does_not_define_them(self):
        text = read("data.js")
        self.assertNotRegex(text, r"(?m)^(const|let|var)\s+PREDICTIVE_SCORES\b")
        self.assertNotIn("data/predictive_scores", text)


if __name__ == "__main__":
    unittest.main()
