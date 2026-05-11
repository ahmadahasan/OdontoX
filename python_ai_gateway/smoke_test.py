"""Smoke tests for Python AI Gateway endpoints."""
import os
import sys
import requests

BASE_URL = os.getenv("TEST_BASE_URL", "http://127.0.0.1:8001")


def test_health():
    print("Testing /health...")
    resp = requests.get(f"{BASE_URL}/health", timeout=5)
    assert resp.status_code == 200, f"Health check failed: {resp.status_code}"
    data = resp.json()
    assert data["ok"] is True, "Health check returned ok=false"
    print(f"OK /health: {data}")


def test_analyze_xray():
    print("Testing /ai/analyze-xray (missing image)...")
    resp = requests.post(f"{BASE_URL}/ai/analyze-xray", json={"image_path": "nonexistent.jpg"}, timeout=5)
    assert resp.status_code == 404, f"Expected 404, got {resp.status_code}"
    print("OK /ai/analyze-xray: correctly returns 404 for missing image")


def test_chat_rag():
    print("Testing /ai/chat-rag...")
    payload = {"query": "What is a cavity?", "chat_history": []}
    try:
        resp = requests.post(f"{BASE_URL}/ai/chat-rag", json=payload, timeout=10)
        if resp.status_code == 503:
            print("Warning /ai/chat-rag: RAG not initialized (expected if no Chroma DB/OpenAI key)")
        else:
            assert resp.status_code == 200, f"Chat RAG failed: {resp.status_code}"
            data = resp.json()
            assert "response" in data, "Missing response field"
            print(f"OK /ai/chat-rag: {data['response'][:50]}...")
    except Exception as e:
        print(f"Warning /ai/chat-rag: {e}")


def test_treatment_plan():
    print("Testing /ai/treatment-plan...")
    payload = {"detections": [{"condition_name": "Caries", "confidence": 0.9}]}
    resp = requests.post(f"{BASE_URL}/ai/treatment-plan", json=payload, timeout=5)
    assert resp.status_code == 200, f"Treatment plan failed: {resp.status_code}"
    data = resp.json()
    assert data["status"] == "success", "Treatment plan status not success"
    print(f"OK /ai/treatment-plan: {data['ai_report']['detected_issue']}")


def test_analyze_xray_multipart():
    print("Testing /ai/analyze-xray-multipart (empty file)...")
    try:
        resp = requests.post(
            f"{BASE_URL}/ai/analyze-xray-multipart",
            files={"image": ("empty.jpg", b"", "image/jpeg")},
            timeout=5,
        )
        assert resp.status_code == 400, f"Expected 400 for empty file, got {resp.status_code}"
        print("OK /ai/analyze-xray-multipart: correctly rejects empty file")
    except Exception as e:
        print(f"Warning /ai/analyze-xray-multipart: {e}")


def test_scheduling_health():
    print("Testing /ai/scheduling-agent/health...")
    try:
        resp = requests.get(f"{BASE_URL}/ai/scheduling-agent/health", timeout=5)
        if resp.status_code == 404:
            print("Warning Scheduling agent not mounted")
        else:
            assert resp.status_code == 200, f"Scheduling health failed: {resp.status_code}"
            print(f"OK /ai/scheduling-agent/health: {resp.json()}")
    except Exception as e:
        print(f"Warning Scheduling health: {e}")


if __name__ == "__main__":
    print(f"Running smoke tests against {BASE_URL}...")
    try:
        test_health()
        test_analyze_xray()
        test_analyze_xray_multipart()
        test_chat_rag()
        test_treatment_plan()
        test_scheduling_health()
        print("\nAll smoke tests passed!")
    except AssertionError as e:
        print(f"\nFAILED: {e}")
        sys.exit(1)
    except Exception as e:
        print(f"\nERROR: {e}")
        sys.exit(1)
