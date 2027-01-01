"""Understands customer messages with scikit-learn.

Two small models share the same text features (TF-IDF of words and of letter groups):
  1. a logistic regression classifier that says what the customer wants
  2. a nearest-question search over the business's own questions and answers
Letter groups help with spelling mistakes and Nepali written in English letters.
"""
import csv
import unicodedata
import warnings
from pathlib import Path

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.pipeline import FeatureUnion, make_pipeline

# scikit-learn 1.10 renames C to alpha. C still works up to 1.13 and in older versions.
warnings.filterwarnings("ignore", message="'C' was deprecated", category=FutureWarning)

DATA = Path(__file__).parent / "data" / "intents.csv"

# Words too common to tell two questions apart, in English and romanised Nepali.
FILLER = set(
    "a an the is are am was be do does did you your u i me my we our it its this that these "
    "to of for on in at and or have has can could will would please pls sir madam dai didi hajur "
    "what how any there with ho cha chha xa ko ki le lai yo tyo ma ra ta ni malai mero tapai".split()
)


def normalise(text):
    text = unicodedata.normalize("NFKC", text).lower()
    # Keep letters, marks (Devanagari vowel signs) and digits.
    return " ".join("".join(c if unicodedata.category(c)[0] in "LMN" else " " for c in text).split())


def without_filler(text):
    words = normalise(text).split()
    return " ".join(w for w in words if w not in FILLER)


def features(preprocessor):
    return FeatureUnion([
        ("words", TfidfVectorizer(preprocessor=preprocessor, token_pattern=r"\S+", ngram_range=(1, 2), sublinear_tf=True)),
        ("letters", TfidfVectorizer(preprocessor=preprocessor, analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True)),
    ])


def load_data():
    with DATA.open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    return [r["text"] for r in rows], [r["intent"] for r in rows]


def build_classifier():
    return make_pipeline(features(normalise), LogisticRegression(C=20, max_iter=2000, class_weight="balanced"))


class Assistant:
    def __init__(self):
        self.texts, intents = load_data()
        self.classifier = build_classifier().fit(self.texts, intents)

    def intent(self, message):
        chances = self.classifier.predict_proba([message])[0]
        best = chances.argmax()
        return {"name": str(self.classifier.classes_[best]), "confidence": round(float(chances[best]), 3)}

    def match(self, message, entries):
        """Returns the closest known question and how close it is, from 0 to 1."""
        if not entries or not without_filler(message):
            return None
        questions = [e["question"] for e in entries]
        # The training messages teach the search which words are common.
        vectoriser = features(without_filler).fit(self.texts + questions)
        scores = cosine_similarity(vectoriser.transform([message]), vectoriser.transform(questions))[0]
        best = scores.argmax()
        return {"id": entries[best]["id"], "score": round(float(scores[best]), 3)}

    def analyze(self, message, entries):
        return {"intent": self.intent(message), "match": self.match(message, entries)}
