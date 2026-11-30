#!/usr/bin/python3
import fcntl
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path("/opt/magenis")
SETTINGS = (".env", ".env.api", ".env.web")
SERVICES = ("api", "web")
WEB_KEYS = {"API_ORIGIN", "SITE_ORIGIN", "FACEBOOK_URL", "WHATSAPP_URL", "TIKTOK_URL"}
MIN_FREE_BYTES = 4 * 1024**3
MAX_HEADER = 128 * 1024
PRODUCTION_URL = "https://magenis.store"


class DeploymentError(Exception):
    pass


def docker(*args, **kwargs):
    return subprocess.run(["docker", *args], check=True, **kwargs)


def compose(directory, *args, **kwargs):
    return docker(
        "compose", "--project-directory", str(directory),
        "--env-file", str(directory / ".env"), "-f", str(directory / "compose.yaml"),
        *args, **kwargs,
    )


def read_request(stream):
    raw = stream.readline(MAX_HEADER + 1)
    if len(raw) > MAX_HEADER or not raw.endswith(b"\n"):
        raise DeploymentError("Cabecera de despliegue inválida.")
    try:
        request = json.loads(raw)
    except (ValueError, UnicodeError) as error:
        raise DeploymentError("Cabecera de despliegue inválida.") from error

    if request == {"mode": "check"}:
        return request
    if not isinstance(request, dict) or request.keys() != {"mode", "sha", "api_env", "web_env"}:
        raise DeploymentError("Cabecera de despliegue inválida.")
    web = request["web_env"]
    if (
        request["mode"] != "release"
        or not isinstance(request["sha"], str)
        or not re.fullmatch(r"[0-9a-f]{40}", request["sha"])
        or not isinstance(request["api_env"], str)
        or not request["api_env"].strip()
        or "\x00" in request["api_env"]
        or not isinstance(web, dict)
        or web.keys() != WEB_KEYS
        or any(not isinstance(value, str) or any(ch in value for ch in "\r\n\x00") for value in web.values())
        or web["SITE_ORIGIN"] != PRODUCTION_URL
    ):
        raise DeploymentError("Configuración de despliegue inválida.")
    return request


def preflight():
    engine_path = docker("info", "--format", "{{.DockerRootDir}}", stdout=subprocess.PIPE, text=True).stdout.strip()
    if not engine_path or any(
        shutil.disk_usage(path).free < MIN_FREE_BYTES for path in {ROOT, Path(engine_path)}
    ):
        raise DeploymentError("Se requieren al menos 4 GiB libres para desplegar.")
    verify_images(config(ROOT))


def config(directory):
    try:
        result = compose(
            directory, "config", "--format", "json",
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True,
        )
        return json.loads(result.stdout)["services"]
    except (subprocess.CalledProcessError, ValueError, KeyError) as error:
        raise DeploymentError("Docker Compose rechazó la configuración.") from error


def postgres_target(environment):
    url = urlsplit(environment.get("DATABASE_URL", ""))
    if url.scheme not in {"postgresql", "postgres"} or not url.hostname or url.path != "/magenis":
        raise DeploymentError("La base configurada debe ser magenis en Personalserver.")
    return url.hostname, url.port or 5432


def stage_release(stage, request):
    sha = request["sha"]
    shutil.copyfile(ROOT / "compose.yaml", stage / "compose.yaml")
    (stage / ".env").write_text(f"RELEASE={sha}\n", encoding="utf-8")
    (stage / ".env.api").write_text(request["api_env"], encoding="utf-8")
    web = request["web_env"]
    rows = ["NODE_ENV=production"]
    rows.extend(
        key + "=" + json.dumps(value.replace("$", "$$"), ensure_ascii=False)
        for key, value in sorted(web.items())
    )
    (stage / ".env.web").write_text("\n".join(rows) + "\n", encoding="utf-8")

    previous = config(ROOT)
    staged = config(stage)
    api = staged["api"]["environment"]
    if (
        postgres_target(api) != postgres_target(previous["api"]["environment"])
        or api.get("NODE_ENV") != "production"
        or str(api.get("API_PORT")) != "4310"
        or len(api.get("JWT_SECRET") or "") < 32
        or any(not api.get(key) for key in ("MINIO_ENDPOINT", "MINIO_BUCKET", "MINIO_ACCESS_KEY", "MINIO_SECRET_KEY"))
        or not web["API_ORIGIN"]
        or any(staged["web"]["environment"].get(key) != value for key, value in web.items())
        or any(staged[name]["image"] != f"magenis-{name}:{sha}" for name in SERVICES)
    ):
        raise DeploymentError("La configuración no coincide con el entorno de producción.")
    return previous


def receive_images(stream, sha):
    with subprocess.Popen(["docker", "image", "load", "--quiet"], stdin=subprocess.PIPE) as loader:
        try:
            shutil.copyfileobj(stream, loader.stdin, length=1024 * 1024)
        finally:
            loader.stdin.close()
        if loader.wait():
            raise DeploymentError("No se pudieron cargar las imágenes.")
    for service in SERVICES:
        image = docker(
            "image", "inspect", "--format", '{{index .Config.Labels "org.opencontainers.image.revision"}}',
            f"magenis-{service}:{sha}", stdout=subprocess.PIPE, text=True,
        ).stdout.strip()
        if image != sha:
            raise DeploymentError("La revisión de las imágenes no coincide con el commit.")


def backup(stage, sha):
    dump = stage / "postgres.dump"
    with dump.open("wb") as output:
        docker("exec", "magenis-postgres", "pg_dump", "-U", "postgres", "-d", "magenis", "-Fc", stdout=output)
    with dump.open("rb") as source:
        docker("exec", "-i", "magenis-postgres", "pg_restore", "--file=/dev/null", stdin=source, stdout=subprocess.DEVNULL)
    folder = Path(tempfile.mkdtemp(prefix=f"release-{sha[:12]}-", dir=ROOT / "backups"))
    dump.replace(folder / dump.name)
    for filename in SETTINGS:
        shutil.copyfile(ROOT / filename, folder / filename)
    print(f"Respaldo verificado en {folder}.", flush=True)
    return folder


def install_settings(source):
    with tempfile.TemporaryDirectory(prefix=".env-", dir=ROOT) as tmp:
        import_dir = Path(tmp)
        for filename in SETTINGS:
            shutil.copyfile(source / filename, import_dir / filename)
        for filename in SETTINGS:
            (import_dir / filename).replace(ROOT / filename)


def smoke():
    for url in (
        PRODUCTION_URL + "/products",
        PRODUCTION_URL + "/api/categories",
        PRODUCTION_URL + "/admin/sign-in",
        "https://api.magenis.store/api/categories",
    ):
        subprocess.run(
            ["curl", "--fail", "--silent", "--show-error", "--output", "/dev/null",
             "--retry", "3", "--retry-all-errors", "--max-time", "10", url],
            check=True,
        )


def verify_images(expected):
    for name in SERVICES:
        image_id = docker(
            "image", "inspect", "--format", "{{.Id}}", expected[name]["image"],
            stdout=subprocess.PIPE, text=True,
        ).stdout.strip()
        container_image = docker(
            "inspect", "--format", "{{.Image}}", f"magenis-{name}", stdout=subprocess.PIPE, text=True,
        ).stdout.strip()
        if not image_id or image_id != container_image:
            raise DeploymentError("Un contenedor quedó en una versión distinta a la esperada.")


def start_services():
    compose(ROOT, "up", "-d", "--wait", "--wait-timeout", "180")


def activate(stage, snapshot, previous):
    expected = config(stage)
    try:
        install_settings(stage)
        start_services()
        verify_images(expected)
        smoke()
    except (OSError, subprocess.SubprocessError, DeploymentError, KeyboardInterrupt):
        print("Falló la nueva versión. Se intenta recuperar la versión anterior.", file=sys.stderr)
        try:
            install_settings(snapshot)
            start_services()
            verify_images(previous)
            smoke()
        except (OSError, subprocess.SubprocessError, DeploymentError) as error:
            raise DeploymentError(f"El rollback requiere intervención. Respaldo: {snapshot}") from error
        raise DeploymentError("La versión anterior volvió a estar disponible.") from None


def deploy(stream, request):
    sha = request["sha"]
    with tempfile.TemporaryDirectory(prefix=".deploy-", dir=ROOT) as tmp:
        stage = Path(tmp)
        previous = stage_release(stage, request)
        if all(previous[name]["image"] == f"magenis-{name}:{sha}" for name in SERVICES):
            # Keep the known-good image IDs when rerunning the active commit.
            with open(os.devnull, "wb") as sink:
                shutil.copyfileobj(stream, sink, length=1024 * 1024)
        else:
            receive_images(stream, sha)
        snapshot = backup(stage, sha)
        try:
            compose(
                stage, "run", "--rm", "--no-deps", "api",
                "node", "node_modules/prisma/build/index.js", "migrate", "deploy",
            )
        except subprocess.CalledProcessError as error:
            raise DeploymentError(f"Falló Prisma. Respaldo: {snapshot}") from error
        activate(stage, snapshot, previous)
    print(f"Producción verificada con el commit {sha}.")


def main():
    os.umask(0o077)
    request = read_request(sys.stdin.buffer)
    with (ROOT / ".deploy.lock").open("a", encoding="utf-8") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as error:
            raise DeploymentError("Hay otro despliegue en curso.") from error
        preflight()
        if request["mode"] == "check":
            print("Personalserver listo para recibir imágenes.")
        else:
            deploy(sys.stdin.buffer, request)


if __name__ == "__main__":
    try:
        main()
    except DeploymentError as error:
        print(error, file=sys.stderr)
        sys.exit(1)
    except (OSError, ValueError, subprocess.SubprocessError):
        print("Falló una operación del despliegue. Revisa el paso anterior.", file=sys.stderr)
        sys.exit(1)
