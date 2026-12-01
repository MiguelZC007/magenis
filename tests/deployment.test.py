import importlib.util
import io
import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

script = Path(__file__).resolve().parents[1] / "deploy/scripts/deploy-production.py"
spec = importlib.util.spec_from_file_location("deployment", script)
deployment = importlib.util.module_from_spec(spec)
spec.loader.exec_module(deployment)


class ProductionDeploymentTest(unittest.TestCase):
    def test_request_keeps_the_docker_stream_intact(self):
        web = {key: "" for key in deployment.WEB_KEYS}
        web["SITE_ORIGIN"] = deployment.PRODUCTION_URL
        request = {"mode": "release", "sha": "a" * 40, "api_env": "API_PORT=4310\n", "web_env": web}
        stream = io.BytesIO(json.dumps(request).encode() + b"\n\x1f\x8bexample")
        self.assertEqual(deployment.read_request(stream), request)
        self.assertEqual(stream.read(), b"\x1f\x8bexample")
        invalid_request = io.BytesIO(b'{"mode":"release","sha":"../backup"}\n')
        with self.assertRaises(deployment.DeploymentError):
            deployment.read_request(invalid_request)

    def test_insufficient_disk_stops_before_loading_images(self):
        with (
            patch.object(deployment, "docker", return_value=SimpleNamespace(stdout="/var/lib/docker\n")),
            patch.object(deployment.shutil, "disk_usage", return_value=SimpleNamespace(free=1)),
            patch.object(deployment, "compose") as compose,
        ):
            with self.assertRaisesRegex(deployment.DeploymentError, "4 GiB"):
                deployment.preflight()
            compose.assert_not_called()

    def test_failed_migration_leaves_the_active_configuration_in_place(self):
        with (
            tempfile.TemporaryDirectory() as directory,
            patch.object(deployment, "stage_release") as stage,
            patch.object(deployment, "receive_images") as receive,
            patch.object(deployment, "backup", return_value=Path("/backups/release")),
            patch.object(deployment, "compose", side_effect=subprocess.CalledProcessError(1, "prisma")),
            patch.object(deployment, "activate") as activate,
        ):
            with patch.object(deployment, "ROOT", Path(directory)):
                bundle = io.BytesIO()
                request = {"sha": "a" * 40}
                with self.assertRaisesRegex(deployment.DeploymentError, "Falló Prisma"):
                    deployment.deploy(bundle, request)
            stage.assert_called_once()
            receive.assert_called_once()
            activate.assert_not_called()

    def test_rerun_of_active_sha_preserves_the_image_tags(self):
        sha = "a" * 40
        active = {name: {"image": f"magenis-{name}:{sha}"} for name in deployment.SERVICES}
        stream = io.BytesIO(b"image payload")
        with (
            tempfile.TemporaryDirectory() as directory,
            patch.object(deployment, "stage_release", return_value=active),
            patch.object(deployment, "receive_images") as receive,
            patch.object(deployment, "backup", return_value=Path("/backups/release")),
            patch.object(deployment, "compose"),
            patch.object(deployment, "activate") as activate,
        ):
            with patch.object(deployment, "ROOT", Path(directory)):
                deployment.deploy(stream, {"sha": sha})
            receive.assert_not_called()
            activate.assert_called_once()
            self.assertEqual(stream.read(), b"")

    def test_failed_health_check_restores_the_previous_settings_and_images(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            stage, backup = root / "stage", root / "backup"
            stage.mkdir()
            backup.mkdir()
            for filename in deployment.SETTINGS:
                (stage / filename).write_text("new", encoding="utf-8")
                (backup / filename).write_text("previous", encoding="utf-8")
            previous = {"api": {"image": "magenis-api:previous"}}
            expected = {"api": {"image": "magenis-api:new"}}
            with (
                patch.object(deployment, "ROOT", root),
                patch.object(deployment, "config", return_value=expected),
                patch.object(deployment, "start_services") as start,
                patch.object(deployment, "verify_images") as verify,
                patch.object(deployment, "smoke", side_effect=[subprocess.CalledProcessError(22, "curl"), None]),
            ):
                with self.assertRaisesRegex(deployment.DeploymentError, "anterior volvió"):
                    deployment.activate(stage, backup, previous)
            self.assertEqual(start.call_count, 2)
            self.assertEqual([call.args[0] for call in verify.call_args_list], [expected, previous])
            for filename in deployment.SETTINGS:
                self.assertEqual((root / filename).read_text(encoding="utf-8"), "previous")


if __name__ == "__main__":
    unittest.main()
