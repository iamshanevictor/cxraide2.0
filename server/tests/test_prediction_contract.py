"""Route tests with stand-ins for the trained models; no Torch or weights needed."""

import base64
import io
from pathlib import Path
import sys
import unittest
from unittest import mock

from PIL import Image

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import app as server  # noqa: E402
import model_service  # noqa: E402

FINDING = {"boxes": [1, 2, 10, 20], "label": "Cardiomegaly", "score": 0.7}


class FakeTensor:
    def unsqueeze(self, dimension):
        return self


def upload(width=64, height=64, **fields):
    buffer = io.BytesIO()
    Image.new("RGB", (width, height), "white").save(buffer, "PNG")
    buffer.seek(0)
    return {"image": (buffer, "synthetic.png"), **fields}


def decode(data_url):
    return Image.open(io.BytesIO(base64.b64decode(data_url.split(",", 1)[1])))


class RouteTests(unittest.TestCase):
    def setUp(self):
        self.client = server.app.test_client()

    def with_models(self, **replacements):
        stand_ins = {
            "get_model": lambda: (object(), object()),
            "transform": lambda _: FakeTensor(),
            "predict": lambda _: [FINDING],
            "predict_it2_only": lambda _: [],
        }
        stand_ins.update(replacements)
        return mock.patch.multiple(model_service, **stand_ins)

    def post(self, data):
        return self.client.post("/api/predict", data=data, content_type="multipart/form-data")

    def test_missing_models_give_a_clear_error_and_no_predictions(self):
        with mock.patch.multiple(model_service, torch_available=False, model_it2=None, model_it3=None):
            response = self.post(upload())
            status = self.client.get("/api/model-status").get_json()
        self.assertEqual(response.status_code, 503)
        self.assertIn("PyTorch is not installed", response.get_json()["error"])
        self.assertNotIn("predictions", response.get_json())
        self.assertEqual(status["status"], "unavailable")
        self.assertIn("PyTorch", status["reason"])

    def test_images_are_fitted_to_the_model_square_without_stretching(self):
        with self.with_models():
            body = self.post(upload(width=200, height=100)).get_json()
        self.assertEqual(body["predictions"], [FINDING])
        image = decode(body["clean_image"])
        self.assertEqual(image.size, (512, 512))
        self.assertEqual(image.getpixel((256, 10)), (0, 0, 0))
        self.assertEqual(image.getpixel((256, 256)), (255, 255, 255))

    def test_it2_request_uses_only_the_it2_model(self):
        with self.with_models():
            body = self.post(upload(model_type="it2")).get_json()
        self.assertEqual(body["predictions"], [])
        self.assertEqual(body["model_used"], "it2")

    def test_a_failed_model_run_is_an_error_not_an_empty_result(self):
        def fail(_):
            raise RuntimeError("secret detail")

        with self.with_models(predict=fail):
            response = self.post(upload())
        self.assertEqual(response.status_code, 500)
        self.assertNotIn("secret detail", response.get_data(as_text=True))
        self.assertNotIn("predictions", response.get_json())

    def test_bad_uploads_are_rejected(self):
        with self.with_models():
            self.assertEqual(self.post({}).status_code, 400)
            self.assertEqual(self.post({"image": (io.BytesIO(b"not an image"), "x.png")}).status_code, 400)

    def test_removed_routes_are_gone(self):
        for path in ("/login", "/check-session", "/admin/reset-password", "/predict", "/model-status"):
            with self.subTest(path=path):
                self.assertEqual(self.client.post(path).status_code, 404)

    def test_health_and_loading_status_do_not_list_server_paths(self):
        self.assertEqual(self.client.get("/health").get_json(), {"status": "healthy"})
        body = self.client.get("/api/loading-status").get_json()
        self.assertNotIn("python_path", body)


class ModelLoadingTests(unittest.TestCase):
    def test_unloadable_weights_are_reported(self):
        with mock.patch.multiple(model_service, torch_available=True, model_it2=None, model_it3=None,
                                 model_load_error=None, load_specific_model=lambda *_: None), \
                mock.patch.object(model_service.os.path, "exists", lambda _: True):
            self.assertEqual(model_service.get_model(), (None, None))
            self.assertIn("could not be loaded", model_service.unavailable_reason())


if __name__ == "__main__":
    unittest.main()
