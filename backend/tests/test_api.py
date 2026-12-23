import tempfile
import unittest
from pathlib import Path
from fastapi.testclient import TestClient
from main import create_app



class APITest(unittest.TestCase):
    def test_application_lifecycle(self):
        with tempfile.TemporaryDirectory() as tmp:
            with TestClient(create_app(Path(tmp) / "test.db")) as client:
                item = {"company":"Demo Test", "job_title":"Data Engineer", "state":"NJ", "city":"Newark"}
                r = client.post("/api/applications", json=item)
                self.assertEqual(r.status_code, 201)
                id = r.json()["id"]
                self.assertEqual(client.get("/api/summary").json()["total"], 1)
                self.assertEqual(len(client.get("/api/applications", params={"search":"engineer"}).json()), 1)
                self.assertEqual(client.get("/api/applications", params={"state":"NY"}).json(), [])
                self.assertEqual(client.get("/api/applications", params={"search":"%"}).json(), [])
                item["status"] = "Interview"
                self.assertEqual(client.put(f"/api/applications/{id}", json=item).status_code, 200)
                self.assertEqual(client.get(f"/api/applications/{id}/history").json()[0]["new_status"], "Interview")
                self.assertEqual(client.get("/api/summary").json()["active"], 1)
                self.assertIn("Demo Test", client.get("/api/export").text)
                self.assertEqual(client.delete(f"/api/applications/{id}").status_code, 204)
                self.assertEqual(client.get("/api/summary").json()["total"], 0)
                self.assertEqual(client.get(f"/api/applications/{id}/history").status_code, 404)

    def test_validation(self):
        with tempfile.TemporaryDirectory() as tmp:
            with TestClient(create_app(Path(tmp) / "test.db")) as client:
                self.assertEqual(client.post("/api/applications", json={"company":" ", "job_title":"Engineer","state":"NJ"}).status_code, 422)
                self.assertEqual(client.post("/api/applications", json={"company":"Valid", "job_title":"Engineer","state":"XX"}).status_code, 422)
                self.assertEqual(client.post("/api/applications", json={"company":"Valid", "job_title":"Engineer","state":"NJ","job_url":"javascript:alert(1)"}).status_code, 422)

if __name__ == "__main__":
    unittest.main()
