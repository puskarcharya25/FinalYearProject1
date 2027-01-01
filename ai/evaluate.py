"""Measures the intent classifier with 5-fold cross-validation: python ai/evaluate.py"""
from sklearn.metrics import accuracy_score, classification_report
from sklearn.model_selection import StratifiedKFold, cross_val_predict

from model import build_classifier, load_data

texts, intents = load_data()
folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
model = build_classifier()
chances = cross_val_predict(model, texts, intents, cv=folds, method="predict_proba")
names = sorted(set(intents))
predicted = [names[row.argmax()] for row in chances]
print(f"{len(texts)} messages, accuracy {accuracy_score(intents, predicted):.1%}")
# Optimus only acts on a message when it is at least this sure (see server/src/assistant.js).
sure = [(p == i) for p, i, row in zip(predicted, intents, chances) if row.max() >= 0.6]
print(f"when at least 60% sure ({len(sure)} messages), accuracy {sum(sure) / len(sure):.1%}\n")
print(classification_report(intents, predicted, zero_division=0))
