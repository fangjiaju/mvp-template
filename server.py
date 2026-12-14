#!/usr/bin/env python3
"""Local static server plus a small same-origin proxy for the DQD APIs."""

import hashlib
import json
import mimetypes
import os
import sys
import threading
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


ROOT = os.path.dirname(os.path.abspath(__file__))
MAX_REMOTE_IMAGE_BYTES = 8 * 1024 * 1024
API_HEADERS = {"User-Agent": "MVP-Template-Studio/1.0", "Accept": "application/json"}
ALLOWED_IMAGE_HOSTS = {"img1.dongdianqiu.com", "sd.dongdianqiu.com", "sport-data.dongdianqiu.com"}
PLAYER_CACHE = {}
IMAGE_CACHE_DIR = os.environ.get("MVP_IMAGE_CACHE_DIR", os.path.join(ROOT, ".image-cache"))
IMAGE_CACHE_LOCKS = {}
IMAGE_CACHE_LOCKS_GUARD = threading.Lock()


def fetch_bytes(url, headers=None):
    request = urllib.request.Request(url, headers={**API_HEADERS, **(headers or {})})
    with urllib.request.urlopen(request, timeout=20) as response:
        return response.read(), response.headers.get_content_type()


def fetch_json(url):
    payload, _ = fetch_bytes(url)
    return json.loads(payload.decode("utf-8"))


def fetch_cached_image(url):
    cache_key = hashlib.sha256(url.encode("utf-8")).hexdigest()
    body_path = os.path.join(IMAGE_CACHE_DIR, cache_key + ".body")
    type_path = os.path.join(IMAGE_CACHE_DIR, cache_key + ".type")
    with IMAGE_CACHE_LOCKS_GUARD:
        cache_lock = IMAGE_CACHE_LOCKS.setdefault(cache_key, threading.Lock())
    with cache_lock:
        if os.path.isfile(body_path) and os.path.isfile(type_path):
            with open(body_path, "rb") as body_file, open(type_path, "r", encoding="utf-8") as type_file:
                return body_file.read(), type_file.read().strip()
        request = urllib.request.Request(
            url,
            headers={**API_HEADERS, "Accept": "image/avif,image/webp,image/png,image/jpeg,*/*"},
        )
        with urllib.request.urlopen(request, timeout=20) as response:
            body = response.read(MAX_REMOTE_IMAGE_BYTES + 1)
            if len(body) > MAX_REMOTE_IMAGE_BYTES or response.read(1):
                raise ValueError("图片超过 8 MB 限制")
            content_type = response.headers.get_content_type()
        os.makedirs(IMAGE_CACHE_DIR, exist_ok=True)
        body_temp = body_path + ".tmp-" + str(threading.get_ident())
        type_temp = type_path + ".tmp-" + str(threading.get_ident())
        with open(body_temp, "wb") as body_file:
            body_file.write(body)
        with open(type_temp, "w", encoding="utf-8") as type_file:
            type_file.write(content_type or "")
        os.replace(body_temp, body_path)
        os.replace(type_temp, type_path)
        return body, content_type


def walk(value):
    if isinstance(value, dict):
        yield value
        for child in value.values():
            yield from walk(child)
    elif isinstance(value, list):
        for child in value:
            yield from walk(child)


def find_csl_competition():
    url = "https://api.dongdianqiu.com/v2/config/data_menu?mark=gif&platform=iphone&version=850&isDarkMode=0&app=dqd"
    payload = fetch_json(url)
    matches = []
    for item in walk(payload):
        if item.get("label") != "中超" and item.get("title") != "中超":
            continue
        if not item.get("season_id"):
            continue
        standing = next((tab.get("url") for tab in item.get("sub_tabs", []) if tab.get("title") == "积分"), None)
        if not standing:
            continue
        record = {
            "label": "中超",
            "competition_id": str(item.get("competition_id", "50000043")),
            "season_id": str(item["season_id"]),
            "season_title": str((item.get("season") or {}).get("title", "")),
            "standing_url": standing,
        }
        if record["season_id"] not in {match["season_id"] for match in matches}:
            matches.append(record)
    if not matches:
        raise RuntimeError("未找到中超赛事")
    return matches[0]


def find_teams(season_id):
    url = "https://sport-data.dongdianqiu.com/soccer/biz/data/standing?season_id=" + urllib.parse.quote(str(season_id)) + "&app=dqd&version=850&platform=ios&language=zh-cn&app_type="
    payload = fetch_json(url)
    teams = []
    seen = set()
    for item in walk(payload):
        team_id = item.get("team_id")
        name = item.get("team_name")
        logo = item.get("team_logo")
        if not team_id or not name or not logo or str(team_id) in seen:
            continue
        seen.add(str(team_id))
        teams.append({
            "team_id": str(team_id),
            "team_name": name,
            "team_logo": "/api/csl/image?url=" + urllib.parse.quote(logo, safe=""),
            "source_logo": logo,
        })
    if not teams:
        raise RuntimeError("中超积分榜没有球队数据")
    return teams


def proxied_image_url(url):
    if not url:
        return ""
    return "/api/csl/image?url=" + urllib.parse.quote(url, safe="")


def find_members(team_id, team=None):
    url = "https://sport-data.dongdianqiu.com/soccer/biz/dqd/v1/team/member_v2/" + urllib.parse.quote(str(team_id)) + "?app=dqd&version=850&platform=ios&language=zh-cn&app_type="
    payload = fetch_json(url)
    members = []
    seen = set()
    groups = ((payload.get("data") or {}).get("list") or []) if isinstance(payload, dict) else []
    allowed_types = {"attacker", "midfielder", "defender", "goalkeeper"}
    for group in groups:
        if group.get("type") not in allowed_types:
            continue
        for person in group.get("data") or []:
            person_id = str(person.get("person_id", ""))
            name = person.get("person_name")
            if not name or person_id in seen:
                continue
            seen.add(person_id)
            members.append({
                "person_id": person_id,
                "person_name": name,
                "person_en_name": person.get("person_en_name", ""),
                "position": group.get("title", ""),
                "person_logo": proxied_image_url(person.get("person_logo", "")),
                "team_id": str((team or {}).get("team_id", team_id)),
                "team_name": (team or {}).get("team_name", ""),
                "team_logo": (team or {}).get("team_logo", ""),
            })
    return members


def find_all_players(season_id):
    season_key = str(season_id)
    if season_key in PLAYER_CACHE:
        return PLAYER_CACHE[season_key]
    teams = find_teams(season_id)
    players = []
    with ThreadPoolExecutor(max_workers=8) as executor:
        futures = {executor.submit(find_members, team["team_id"], team): team for team in teams}
        for future in as_completed(futures):
            try:
                players.extend(future.result())
            except Exception:
                continue
    players.sort(key=lambda player: (player["team_name"], player["person_name"]))
    PLAYER_CACHE[season_key] = (teams, players)
    return PLAYER_CACHE[season_key]


def preload_player_cache():
    snapshot_path = os.path.join(ROOT, "assets", "csl-players.json")
    try:
        with open(snapshot_path, "r", encoding="utf-8") as snapshot_file:
            snapshot = json.load(snapshot_file)
        season_key = str(snapshot.get("season_id") or "26322")
        players = snapshot.get("players") or []
        teams_by_id = {}
        for player in players:
            team_id = str(player.get("team_id") or "")
            if team_id and team_id not in teams_by_id:
                teams_by_id[team_id] = {
                    "team_id": team_id,
                    "team_name": player.get("team_name") or "",
                    "team_logo": player.get("team_logo") or "",
                }
        if players:
            PLAYER_CACHE[season_key] = (list(teams_by_id.values()), players)
    except (OSError, ValueError, TypeError):
        pass


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def send_json(self, value, status=200):
        body = json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_error_json(self, message, status=502):
        self.send_json({"ok": False, "error": message}, status)

    def normalized_request_path(self):
        parsed = urllib.parse.urlparse(self.path)
        path = urllib.parse.unquote(parsed.path)
        if path == "/mvp-template":
            return "/", parsed.query
        if path.startswith("/mvp-template/"):
            path = path[len("/mvp-template"):]
        return path, parsed.query

    def is_public_static_path(self, path):
        if path not in {"/", "/index.html", "/app.js", "/styles.css"} and not path.startswith("/assets/"):
            return False
        parts = path.split("/")
        if any(part in {".", ".."} or part.startswith(".") for part in parts if part):
            return False
        relative_path = "index.html" if path == "/" else path.lstrip("/")
        candidate = os.path.realpath(os.path.join(ROOT, relative_path))
        root = os.path.realpath(ROOT)
        try:
            if os.path.commonpath((root, candidate)) != root:
                return False
        except ValueError:
            return False
        return os.path.isfile(candidate)

    @staticmethod
    def is_public_api_path(path):
        if path in {"/api/csl/competition", "/api/csl/teams", "/api/csl/players", "/api/csl/image"}:
            return True
        return path.startswith("/api/csl/team/") and path.endswith("/members") and path.count("/") == 5

    def do_GET(self):
        path, query = self.normalized_request_path()
        if path == "/" and urllib.parse.urlparse(self.path).path == "/mvp-template":
            self.send_response(301)
            self.send_header("Location", "/mvp-template/")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        self.path = path + (("?" + query) if query else "")
        parsed = urllib.parse.urlparse(self.path)
        if not self.is_public_api_path(parsed.path) and not self.is_public_static_path(parsed.path):
            self.send_error(404, "Not found")
            return
        if parsed.path == "/api/csl/competition":
            try:
                self.send_json({"ok": True, "competition": find_csl_competition()})
            except Exception as error:
                self.send_error_json(str(error))
            return
        if parsed.path == "/api/csl/teams":
            try:
                query = urllib.parse.parse_qs(parsed.query)
                season_id = (query.get("season_id") or [None])[0] or find_csl_competition()["season_id"]
                self.send_json({"ok": True, "season_id": str(season_id), "teams": find_teams(season_id)})
            except Exception as error:
                self.send_error_json(str(error))
            return
        if parsed.path.startswith("/api/csl/team/") and parsed.path.endswith("/members"):
            try:
                team_id = parsed.path.split("/")[4]
                self.send_json({"ok": True, "team_id": team_id, "players": find_members(team_id)})
            except Exception as error:
                self.send_error_json(str(error))
            return
        if parsed.path == "/api/csl/players":
            try:
                query = urllib.parse.parse_qs(parsed.query)
                season_id = (query.get("season_id") or [None])[0] or find_csl_competition()["season_id"]
                teams, players = find_all_players(season_id)
                self.send_json({"ok": True, "season_id": str(season_id), "team_count": len(teams), "players": players})
            except Exception as error:
                self.send_error_json(str(error))
            return
        if parsed.path == "/api/csl/image":
            try:
                target = (urllib.parse.parse_qs(parsed.query).get("url") or [""])[0]
                target_url = urllib.parse.unquote(target)
                target_parts = urllib.parse.urlparse(target_url)
                target_host = target_parts.hostname
                if (
                    len(target_url) > 2048
                    or target_parts.scheme != "https"
                    or target_parts.username is not None
                    or target_parts.password is not None
                    or target_host not in ALLOWED_IMAGE_HOSTS
                ):
                    self.send_error_json("图片域名不在允许范围", 400)
                    return
                body, content_type = fetch_cached_image(target_url)
                self.send_response(200)
                self.send_header("Content-Type", content_type or mimetypes.guess_type(target_url)[0] or "image/png")
                self.send_header("Cache-Control", "public, max-age=2592000, immutable")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            except Exception as error:
                self.send_error_json(str(error))
            return
        super().do_GET()

    def do_HEAD(self):
        path, query = self.normalized_request_path()
        if not self.is_public_static_path(path):
            self.send_error(404, "Not found")
            return
        self.path = path + (("?" + query) if query else "")
        super().do_HEAD()

    def do_POST(self):
        self.send_error(405, "Method not allowed")


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 4173
    bind_host = os.environ.get("MVP_BIND_HOST", "127.0.0.1")
    os.makedirs(IMAGE_CACHE_DIR, exist_ok=True)
    preload_player_cache()
    print(f"MVP Template Studio: http://{bind_host}:{port}/")
    ThreadingHTTPServer((bind_host, port), Handler).serve_forever()
