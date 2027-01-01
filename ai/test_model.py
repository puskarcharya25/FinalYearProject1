"""Run with: npm run ai:test"""
import unittest

from model import Assistant

ENTRIES = [{"id": i, "question": q} for i, q in {
    "hours": "Opening hours, what time do you open and close?",
    "location": "Where is your shop? Address and location",
    "delivery": "Do you deliver? Delivery time and charge",
    "payment": "How can I pay? Payment methods",
    "wrap": "Do you have gift wrapping?",
    "return": "Can I return or exchange an item?",
    "kurta": "Green Kurta",
    "shawl": "Blue Shawl",
    "bag": "Leather Bag",
}.items()]
BALANCED = 0.36  # the same limit as in server/src/assistant.js


class AssistantTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.assistant = Assistant()

    def answer(self, message):
        """The entry Optimus would use, following the same order as the server."""
        r = self.assistant.analyze(message, ENTRIES)
        intent, match = r["intent"], r["match"]
        if intent["name"] in ("complaint", "human") and intent["confidence"] >= 0.5:
            return None
        if match and match["score"] >= BALANCED:
            return match["id"]
        topics = ("hours", "location", "delivery", "payment")
        return intent["name"] if intent["name"] in topics and intent["confidence"] >= 0.6 else None

    def test_finds_the_right_answer(self):
        for message, expected in {
            "do you deliver to dharan": "delivery",
            "delivery charge kati ho": "delivery",
            "what time do you close tonight": "hours",
            "esewa huncha?": "payment",
            "can you gift wrap it": "wrap",
            "is the green kurta available in M?": "kurta",
            "green kurtha ko price": "kurta",
            "blue shawl cha?": "shawl",
            "how much is the leather bag": "bag",
        }.items():
            with self.subTest(message):
                self.assertEqual(self.answer(message), expected)

    def test_leaves_unknown_questions_to_a_person(self):
        for message in ["are you hiring", "who is the prime minister", "price of iphone 15", "do you sell laptops",
                        "my parcel arrived broken, i want a refund", "let me talk to a real person", "???", ""]:
            with self.subTest(message):
                self.assertIsNone(self.answer(message))

    def test_works_with_nothing_to_search(self):
        self.assertIsNone(self.assistant.analyze("hello", [])["match"])


if __name__ == "__main__":
    unittest.main()
