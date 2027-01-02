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

class DashboardRefreshTests(unittest.TestCase):
    @patch.object(dashboard, "pages")
    def test_public_projects_only(self, pages):
        base = dict(private=False, archived=False, fork=False, disabled=False, size=1,
                    name="active", full_name="owner/active")
        rows = [base, dict(base, name=dashboard.USER), dict(base, size=0)]
        rows += [dict(base, **{k: True}) for k in ("archived", "fork", "private", "disabled")]
        pages.side_effect = [rows, [{"activity_type": k} for k in ("push", "force_push", "branch_creation")]]
        self.assertEqual(dashboard.projects(), [dict(base, pushes=2)])
        self.assertEqual(pages.call_count, 2)
