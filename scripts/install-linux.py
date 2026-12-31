"""Install a private Linux x64 CLI and matched media tools. No root or system changes."""
import hashlib
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile


RELEASE = "https://github.com/anomalyco/bloodshot/releases/download/v0.1.1/bloodshot-0.1.1-linux-x64.tar.gz"
FFMPEG = ("https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-11-30-12-45/"
          "ffmpeg-n8.1.3-1018-g945159fc5b-linux64-gpl-shared-8.1.tar.xz")
UBUNTU = "https://archive.ubuntu.com/ubuntu/pool/main/libg/"
ARCHIVE = "81e318b5fcd81b150e132d4a982801979933cabb27cb2b17d537fe5045decb1f"
PUBLIC = "MCowBQYDK2VwAyEADoTMBoPWXhP5a4iUct2A9AMmT5CtHwMiD+sE/iui2Wg="


def fetch(path, url, expected):
    subprocess.run(["curl", "--proto", "=https", "-fsSL", "--retry", "3", "--max-time", "180",
                    "-o", str(path), url], check=True)
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise SystemExit("Digest mismatch for " + path.name)


def unpack(tmp, dest):
    tools = dest / "bin"
    libs = dest / "lib"
    tools.mkdir(parents=True)
    libs.mkdir()
    fetch(tmp / "cli", RELEASE, ARCHIVE)
    fetch(tmp / "sig", RELEASE + ".sig", "0b6954e9655ea62d75e183f1d8891774c4a4d35c4eb52d63e61039d33673c8a0")
    (tmp / "key").write_text(f"-----BEGIN PUBLIC KEY-----\n{PUBLIC}\n-----END PUBLIC KEY-----\n")
    (tmp / "signed").write_text(f"anomaly.bloodshot.linux-artifact.v1\n{ARCHIVE}\n")
    subprocess.run(["openssl", "pkeyutl", "-verify", "-rawin", "-pubin", "-inkey", "key",
                    "-in", "signed", "-sigfile", "sig"], cwd=tmp, check=True)
    with tarfile.open(tmp / "cli") as archive:
        (tools / "bloodshot").write_bytes(archive.extractfile("bloodshot").read())
    if hashlib.sha256((tools / "bloodshot").read_bytes()).hexdigest() != "bf886265e9b30ecf06be595255aa6683e18d55e8ca657ff958ae44ed60d9cf23":
        raise SystemExit("Digest mismatch for Bloodshot executable")
    fetch(tmp / "media", FFMPEG, "e74164b65c9ea1487ace76af2c1ff7b3b1476bd4d62bd584b0fd986e0a8f3222")
    with tarfile.open(tmp / "media") as archive:
        for member in archive:
            if not member.isfile():
                continue
            name = Path(member.name).name
            if name in ("ffmpeg", "ffprobe"):
                target = tools / name
            elif match := re.fullmatch(r"(lib[a-z]+\.so\.\d+)\.\d+\.\d+", name):
                target = libs / match[1]
            else:
                continue
            with target.open("xb") as output:
                shutil.copyfileobj(archive.extractfile(member), output)
    for binary in tools.iterdir():
        binary.chmod(0o755)
    for url, soname, checksum in [
        ("libglu/libglu1-mesa_9.0.2-1.1build1_amd64.deb", "libGLU.so.1",
         "4288833eebfbf6b00d1ae98159f429e1f7f6398288c9305edeeb185d9ed048d9"),
        ("libglvnd/libopengl0_1.7.0-1build1_amd64.deb", "libOpenGL.so.0",
         "da36bd4d30c13b40b697fa8b72cc09d309ff36a5bd9750341ef78492bf3f3966"),
        ("libglvnd/libglvnd0_1.7.0-1build1_amd64.deb", "libGLdispatch.so.0",
         "33f5e07c74f73c2bfb44086ae0f9e6da52acd6c104d30ffe8fd768d8253d5e82"),
    ]:
        fetch(tmp / "mesa.deb", UBUNTU + url, checksum)
        subprocess.run(["dpkg-deb", "-x", tmp / "mesa.deb", tmp / "mesa"], check=True)
        shutil.copyfile(next((tmp / "mesa").rglob(soname)), libs / soname)
    (libs / ".bloodshot-runtime").touch()
    env = {"PATH": str(tools) + ":/usr/bin:/bin", "LD_LIBRARY_PATH": str(libs)}
    for name, flag, expected in [("bloodshot", "--version", "bloodshot 0.1.1"),
                                 ("ffmpeg", "-version", "ffmpeg version"),
                                 ("ffprobe", "-version", "ffprobe version")]:
        header = subprocess.check_output([tools / name, flag], env=env, text=True).splitlines()[0]
        if not header.startswith(expected):
            raise SystemExit("Unexpected version: " + name)
        print(header)


if __name__ == "__main__":
    if platform.system() != "Linux" or platform.machine() != "x86_64":
        raise SystemExit("This installer requires Linux x86_64.")
    if len(sys.argv) > 2:
        raise SystemExit("Usage: python3 scripts/install-linux.py [NEW_DIRECTORY]")
    target = (Path(sys.argv[1]) if len(sys.argv) == 2 else
              Path.home() / ".local/share/opencode/runtimes/bloodshot/0.1.1").absolute()
    if os.path.lexists(target):
        raise SystemExit("Choose a fresh directory. Destination already exists.")
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as work, tempfile.TemporaryDirectory(dir=target.parent) as stage:
        unpack(Path(work), Path(stage) / "runtime")
        (Path(stage) / "runtime").rename(target)
    print("Installed", target / "bin/bloodshot")
