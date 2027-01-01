import json
import unittest

from memory import LEDGER, validate


class MemoryTests(unittest.TestCase):
    def setUp(self):
        self.state = json.loads(LEDGER.read_text(encoding="utf-8"))

    def test_current(self):
        self.assertEqual(validate(self.state), [])

    def test_candidate_needs_field_evidence(self):
        self.state["candidate"]["field_verified"] = True
        self.state["field"]["host"] = None
        self.assertTrue(validate(self.state))

    def test_no_unsupported_closure(self):
        issue = self.state["issues"][0]
        issue["status"] = "verified"
        issue.pop("verification", None)
        self.assertTrue(validate(self.state))

    def test_wrong_guest_revision(self):
        self.state["field"]["guest"] = "0000000000000000000000000000000000000000"
        self.assertTrue(validate(self.state))

    def test_unique_issue_ids(self):
        self.state["issues"].append(self.state["issues"][0])
        self.assertTrue(validate(self.state))


if __name__ == "__main__":
    unittest.main()
