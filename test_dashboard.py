import unittest
from unittest.mock import patch

from scripts import dashboard


class SummaryTests(unittest.TestCase):
    @patch.object(dashboard, "TOKEN", "test")
    @patch.object(dashboard, "api", return_value={"content": ""})
    @patch.object(dashboard, "model")
    def test_only_complete_generations_are_cached(self, model, api):
        repo = dict(name="example", full_name="owner/example",
                    description="A study planner.", language="Python")
        cache = {}
        for reason in ("length", None):
            model.return_value.return_value = {"choices": [
                {"finish_reason": reason, "text": "A planner that helps students with"}
            ]}
            self.assertEqual(dashboard.summary(repo, cache), repo["description"])
            self.assertEqual(cache, {})

        text = "Plan weekly study sessions."
        model.return_value.return_value = {"choices": [
            {"finish_reason": "stop", "text": text}
        ]}
        self.assertEqual(dashboard.summary(repo, cache), text)
        model.reset_mock()
        self.assertEqual(dashboard.summary(repo, cache), text)
        model.assert_not_called()

    @patch.object(dashboard, "TOKEN", "test")
    @patch.object(dashboard, "api")
    def test_showcase_without_detected_language(self, api):
        from tempfile import TemporaryDirectory
        from pathlib import Path
        from xml.etree import ElementTree

        repo = dict(name="campusbazaar-showcase", language=None)
        with TemporaryDirectory() as tmp, patch.object(dashboard, "OUT", Path(tmp)):
            dashboard.project_card(0, repo, dashboard.summary(repo, {}))
            svg = ElementTree.parse(Path(tmp) / "project-0.svg")
            labels = [node.text for node in svg.iter("{http://www.w3.org/2000/svg}text")]
            self.assertEqual(labels[0], "CampusBazaar")
            self.assertIn("Engineering showcase", labels)
            self.assertIn("pickup coordination", " ".join(labels))
            api.assert_not_called()
