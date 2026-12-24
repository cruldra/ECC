#!/usr/bin/env python3
"""Generate or edit images with [GPT-Image-2.6](https://developers.openai.com/api/docs/guides/image-generation) through the OpenAI Images API, or any proxy that serves the same endpoints, and save them to disk.

Reads the key from `OPENAI_API_KEY` and the endpoint from `OPENAI_BASE_URL` (default `https://api.openai.com/v1`), so a key never appears on the command line. Standard library only, so it runs with any `python3`.
"""

from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import os
import re
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

DEFAULT_BASE_URL = "https://api.openai.com/v1"
DEFAULT_MODEL = "gpt-image-2.6-sunburst"
MAX_EDGE = 3840
MIN_PIXELS = 655_360
MAX_PIXELS = 8_294_400


def check_size(size: str) -> str | None:
    """Check `size` against the GPT-Image-2.6 limits before spending a request on it.

    @return the problem in one sentence, or `None` when the size is allowed
    """
    if size == "auto":
        return None
    match = re.fullmatch(r"(\d+)x(\d+)", size)
    if not match:
        return f"size {size!r} must be WIDTHxHEIGHT or auto"
    width, height = int(match.group(1)), int(match.group(2))
    if width % 16 or height % 16:
        return f"size {size}: width and height must both be multiples of 16"
    if max(width, height) > MAX_EDGE:
        return f"size {size}: no edge may exceed {MAX_EDGE}"
    if max(width, height) > 3 * min(width, height):
        return f"size {size}: aspect ratio must stay within 3:1"
    if not MIN_PIXELS <= width * height <= MAX_PIXELS:
        return f"size {size}: total pixels must be between {MIN_PIXELS:,} and {MAX_PIXELS:,}"
    return None


def request_fields(options: dict) -> dict:
    """Build the request fields shared by generation and editing from `options`, leaving out everything not set so the API applies its own defaults."""
    fields = {"model": options.get("model") or DEFAULT_MODEL, "prompt": options["prompt"]}
    for key in ("size", "quality", "complexity", "background", "moderation", "output_format", "output_compression", "n"):
        if options.get(key) not in (None, ""):
            fields[key] = options[key]
    return fields


def output_paths(options: dict) -> list[str]:
    """List the files to write: `out` itself for one image, `out` with `-1`, `-2`, ... before the suffix for several.

    The suffix follows `output_format` (default `png`), so a `.png` name never holds JPEG bytes.
    """
    out = Path(options["out"])
    suffix = "." + (options.get("output_format") or "png")
    count = int(options.get("n") or 1)
    if count == 1:
        return [str(out.with_suffix(suffix))]
    return [str(out.with_name(f"{out.stem}-{i}{suffix}")) for i in range(1, count + 1)]


def encode_multipart(fields: dict, files: list[tuple[str, str]]) -> tuple[bytes, str]:
    """Encode `fields` and `files` (pairs of form name and path) as `multipart/form-data`, the body `/images/edits` expects.

    @return the body and its `Content-Type` header value
    """
    boundary = uuid.uuid4().hex
    parts: list[bytes] = []
    for name, value in fields.items():
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())
    for name, path in files:
        mime = mimetypes.guess_type(path)[0] or "application/octet-stream"
        head = f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"; filename="{Path(path).name}"\r\nContent-Type: {mime}\r\n\r\n'
        parts.append(head.encode() + Path(path).read_bytes() + b"\r\n")
    parts.append(f"--{boundary}--\r\n".encode())
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


def build_request(options: dict, base_url: str, api_key: str) -> urllib.request.Request:
    """Build the HTTP request: JSON to `/images/generations`, or multipart to `/images/edits` when `options` has input images."""
    fields = request_fields(options)
    headers = {"Authorization": f"Bearer {api_key}"}
    images = options.get("images") or []
    if images:
        files = [("image[]", path) for path in images]
        if options.get("mask"):
            files.append(("mask", options["mask"]))
        body, headers["Content-Type"] = encode_multipart(fields, files)
        url = base_url.rstrip("/") + "/images/edits"
    else:
        body, headers["Content-Type"] = json.dumps(fields).encode(), "application/json"
        url = base_url.rstrip("/") + "/images/generations"
    return urllib.request.Request(url, data=body, headers=headers, method="POST")


def save_images(response: dict, paths: list[str]) -> list[str]:
    """Write the images in `response` into `paths`, creating parent folders: base64 images are decoded, and image links, which models such as Seedream return instead, are downloaded.

    @return the paths written
    @throws ValueError when the response holds fewer images than `paths`, or an image has neither base64 data nor a link
    """
    data = response.get("data") or []
    if len(data) < len(paths):
        raise ValueError(f"expected {len(paths)} image(s), response has {len(data)}")
    for number, (item, path) in enumerate(zip(data, paths), start=1):
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        if item.get("b64_json"):
            Path(path).write_bytes(base64.b64decode(item["b64_json"]))
        elif item.get("url"):
            with urllib.request.urlopen(item["url"], timeout=300) as image:
                Path(path).write_bytes(image.read())
        else:
            raise ValueError(f"image {number} has neither b64_json nor url")
    return paths


def parse_args(argv: list[str]) -> dict:
    """Turn the command line into the `options` dict the other functions take."""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    prompt = parser.add_mutually_exclusive_group(required=True)
    prompt.add_argument("--prompt", help="what to draw, or what to change when --image is given")
    prompt.add_argument("--prompt-file", help="read the prompt from this UTF-8 file")
    parser.add_argument("--out", required=True, help="output file; the suffix follows --format")
    parser.add_argument("--image", action="append", dest="images", help="input or reference image; repeat for several; switches to editing")
    parser.add_argument("--mask", help="PNG whose transparent pixels mark the area to edit (applies to the first --image)")
    parser.add_argument("--model", default=DEFAULT_MODEL, help="gpt-image-2.6-sunburst (detail) or gpt-image-2.6-flare (fast)")
    parser.add_argument("--size", default="1536x1024", help="WIDTHxHEIGHT or auto")
    parser.add_argument("--quality", choices=["low", "medium", "high", "xhigh", "max", "auto"])
    parser.add_argument("--complexity", choices=["low", "medium", "high"])
    parser.add_argument("--background", choices=["auto", "opaque", "transparent"])
    parser.add_argument("--moderation", choices=["auto", "low"])
    parser.add_argument("--format", dest="output_format", choices=["png", "webp", "jpeg"], default="png")
    parser.add_argument("--compression", dest="output_compression", type=int, help="0-100, webp and jpeg only")
    parser.add_argument("--n", type=int, help="number of images, 1-10")
    parser.add_argument("--timeout", type=int, default=600, help="seconds to wait for the API")
    options = vars(parser.parse_args(argv))
    if prompt_file := options.pop("prompt_file"):
        options["prompt"] = Path(prompt_file).read_text(encoding="utf-8")
    return options


def main(argv: list[str]) -> int:
    options = parse_args(argv)
    if problem := check_size(options["size"]):
        print(problem, file=sys.stderr)
        return 2
    api_key = os.environ.get("OPENAI_API_KEY")
    if not api_key:
        print("OPENAI_API_KEY is not set", file=sys.stderr)
        return 2
    request = build_request(options, os.environ.get("OPENAI_BASE_URL") or DEFAULT_BASE_URL, api_key)
    try:
        with urllib.request.urlopen(request, timeout=options["timeout"]) as reply:
            response = json.load(reply)
    except urllib.error.HTTPError as error:
        print(f"HTTP {error.code}: {error.read().decode(errors='replace')[:2000]}", file=sys.stderr)
        return 1
    paths = save_images(response, output_paths(options))
    if options["size"] != "auto" and response.get("size") and response["size"] != options["size"]:
        # Some proxies route through a tool that picks its own size; say so instead of letting a wrong size slip through
        print(f"warning: asked for {options['size']}, got {response['size']}; crop or resize before use", file=sys.stderr)
    print(json.dumps({"files": paths, "size": response.get("size"), "quality": response.get("quality"), "usage": response.get("usage")}))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
