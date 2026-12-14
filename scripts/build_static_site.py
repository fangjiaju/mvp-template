#!/usr/bin/env python3
"""Build a self-contained static bundle (dist/) for GitHub Pages deployment."""

import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import server  # noqa: E402

ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
CONTENT_TYPE_EXT = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
}


def unwrap_remote_image_url(url: str) -> str:
    if not url or not isinstance(url, str):
        return ""
    url = url.strip()
    if url.startswith("/api/csl/image"):
        parsed = urllib.parse.urlparse(url)
        raw = (urllib.parse.parse_qs(parsed.query).get("url") or [""])[0]
        raw = urllib.parse.unquote(raw)
        url = raw.strip()
    parsed_target = urllib.parse.urlparse(url)
    if parsed_target.scheme == "https" and parsed_target.hostname in server.ALLOWED_IMAGE_HOSTS:
        return url
    return ""


def infer_extension(remote_url: str, content_type: str = "") -> str:
    ct = (content_type or "").split(";")[0].strip().lower()
    if ct in CONTENT_TYPE_EXT:
        return CONTENT_TYPE_EXT[ct]
    path_ext = os.path.splitext(urllib.parse.urlparse(remote_url).path)[1].lower()
    if path_ext in ALLOWED_EXTENSIONS:
        return ".jpg" if path_ext == ".jpeg" else path_ext
    return ".jpg"


def download_with_cache(remote_url: str, cache_dir: Path, timeout: int = 15) -> tuple[bytes, str]:
    cache_key = hashlib.sha256(remote_url.encode("utf-8")).hexdigest()
    body_cache = cache_dir / f"{cache_key}.bin"
    meta_cache = cache_dir / f"{cache_key}.ext"

    if body_cache.is_file() and meta_cache.is_file():
        data = body_cache.read_bytes()
        ext = meta_cache.read_text(encoding="utf-8").strip() or ".jpg"
        if data:
            return data, ext

    headers = {
        **server.API_HEADERS,
        "Accept": "image/avif,image/webp,image/png,image/jpeg,*/*",
    }
    last_error = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(remote_url, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = resp.read(server.MAX_REMOTE_IMAGE_BYTES + 1)
                if len(data) > server.MAX_REMOTE_IMAGE_BYTES:
                    raise ValueError("Image exceeds max size limit")
                ext = infer_extension(remote_url, resp.headers.get_content_type())
            cache_dir.mkdir(parents=True, exist_ok=True)
            body_cache.write_bytes(data)
            meta_cache.write_text(ext, encoding="utf-8")
            return data, ext
        except Exception as err:
            last_error = err
            if attempt < 2:
                time.sleep(0.6 * (attempt + 1))
    raise RuntimeError(f"Failed to download {remote_url}: {last_error}")


def load_bundled_data() -> tuple[dict, list[dict], list[dict]]:
    teams_path = ROOT / "assets" / "csl-teams.json"
    players_path = ROOT / "assets" / "csl-players.json"
    teams_doc = json.loads(teams_path.read_text(encoding="utf-8"))
    players_doc = json.loads(players_path.read_text(encoding="utf-8"))
    competition = teams_doc.get("competition") or {
        "label": "中超",
        "competition_id": "50000043",
        "season_id": str(players_doc.get("season_id") or "26322"),
        "season_title": "2026",
    }
    teams = teams_doc.get("teams") or []
    players = players_doc.get("players") or []
    return competition, teams, players


def load_or_sync_csl_data(sync_upstream: bool) -> tuple[dict, list[dict], list[dict]]:
    bundled_comp, bundled_teams, bundled_players = load_bundled_data()
    if not sync_upstream:
        print("Using bundled CSL teams & players JSON (upstream sync disabled).")
        return bundled_comp, bundled_teams, bundled_players

    bundled_by_team: dict[str, list[dict]] = {}
    for p in bundled_players:
        tid = str(p.get("team_id") or "")
        if tid:
            bundled_by_team.setdefault(tid, []).append(p)

    try:
        print("Syncing live CSL competition and teams from upstream...")
        comp = server.find_csl_competition()
        season_id = str(comp["season_id"])
        live_teams = server.find_teams(season_id)
        if len(live_teams) < 12:
            raise RuntimeError(f"Unexpected team count from upstream: {len(live_teams)}")

        players: list[dict] = []
        with ThreadPoolExecutor(max_workers=8) as pool:
            future_map = {
                pool.submit(server.find_members, t["team_id"], t): t for t in live_teams
            }
            for fut in as_completed(future_map):
                team = future_map[fut]
                tid = str(team["team_id"])
                try:
                    members = fut.result()
                    if members:
                        players.extend(members)
                    elif tid in bundled_by_team:
                        players.extend(bundled_by_team[tid])
                except Exception as err:
                    print(f"Warning: failed to sync team {team.get('team_name')} ({tid}): {err}")
                    if tid in bundled_by_team:
                        players.extend(bundled_by_team[tid])

        if len(players) < 200:
            raise RuntimeError(f"Too few players synced ({len(players)}), falling back to snapshot.")

        players.sort(key=lambda item: (item.get("team_name", ""), item.get("person_name", "")))
        competition = {
            "label": comp.get("label") or "中超",
            "competition_id": str(comp.get("competition_id") or "50000043"),
            "season_id": season_id,
            "season_title": str(comp.get("season_title") or bundled_comp.get("season_title") or "2026"),
        }
        print(f"Synced {len(live_teams)} teams and {len(players)} players for season {season_id}.")
        return competition, live_teams, players
    except Exception as err:
        print(f"Upstream sync unavailable ({err}); using bundled CSL snapshot.")
        return bundled_comp, bundled_teams, bundled_players


def build_static_site(out_dir: Path, cache_dir: Path, sync_upstream: bool, download_avatars: bool) -> None:
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    # Copy core static files and assets
    for filename in ("index.html", "app.js", "styles.css"):
        shutil.copy2(ROOT / filename, out_dir / filename)
    shutil.copytree(ROOT / "assets", out_dir / "assets")
    (out_dir / ".nojekyll").write_text("", encoding="utf-8")

    competition, teams, players = load_or_sync_csl_data(sync_upstream=sync_upstream)

    logos_dir = out_dir / "assets" / "csl-logos"
    logos_dir.mkdir(parents=True, exist_ok=True)
    avatars_dir = out_dir / "assets" / "csl-avatars"
    avatars_dir.mkdir(parents=True, exist_ok=True)

    # Ensure every team has a local logo in assets/csl-logos/<team_id>.png
    normalized_teams = []
    team_logo_by_id: dict[str, str] = {}
    for team in teams:
        tid = str(team.get("team_id") or "").strip()
        tname = str(team.get("team_name") or "").strip()
        if not tid or not tname:
            continue
        local_rel = f"assets/csl-logos/{tid}.png"
        local_file = out_dir / local_rel
        if not local_file.is_file() and download_avatars:
            remote_logo = unwrap_remote_image_url(team.get("source_logo") or team.get("team_logo") or "")
            if remote_logo:
                try:
                    body, _ = download_with_cache(remote_logo, cache_dir)
                    local_file.write_bytes(body)
                except Exception as err:
                    print(f"Warning: could not download crest for {tname} ({tid}): {err}")
        final_logo = local_rel if local_file.is_file() else unwrap_remote_image_url(team.get("team_logo") or "")
        team_logo_by_id[tid] = final_logo
        normalized_teams.append({
            "team_id": tid,
            "team_name": tname,
            "team_logo": final_logo,
        })

    # Download player avatars concurrently so all canvas exports stay same-origin
    avatar_tasks: dict[str, tuple[str, str]] = {}
    for player in players:
        pid = str(player.get("person_id") or "").strip()
        raw_logo = player.get("person_logo") or ""
        if not pid:
            continue
        if isinstance(raw_logo, str) and raw_logo.startswith("assets/"):
            continue
        remote_url = unwrap_remote_image_url(raw_logo)
        if remote_url:
            avatar_tasks[pid] = (pid, remote_url)

    avatar_rel_by_pid: dict[str, str] = {}
    if download_avatars and avatar_tasks:
        print(f"Bundling {len(avatar_tasks)} player avatars...")
        failed = 0
        with ThreadPoolExecutor(max_workers=16) as pool:
            fut_to_pid = {
                pool.submit(download_with_cache, remote_url, cache_dir): (pid, remote_url)
                for pid, (_, remote_url) in avatar_tasks.items()
            }
            for fut in as_completed(fut_to_pid):
                pid, remote_url = fut_to_pid[fut]
                try:
                    data, ext = fut.result()
                    rel_path = f"assets/csl-avatars/{pid}{ext}"
                    (out_dir / rel_path).write_bytes(data)
                    avatar_rel_by_pid[pid] = rel_path
                except Exception:
                    failed += 1
                    avatar_rel_by_pid[pid] = remote_url
        print(f"Bundled {len(avatar_tasks) - failed}/{len(avatar_tasks)} avatars locally (fallback URLs: {failed}).")

    normalized_players = []
    for player in players:
        pid = str(player.get("person_id") or "").strip()
        tid = str(player.get("team_id") or "").strip()
        raw_logo = player.get("person_logo") or ""
        if pid in avatar_rel_by_pid:
            person_logo = avatar_rel_by_pid[pid]
        elif isinstance(raw_logo, str) and raw_logo.startswith("assets/"):
            person_logo = raw_logo
        else:
            person_logo = unwrap_remote_image_url(raw_logo)

        team_logo = team_logo_by_id.get(tid)
        if not team_logo:
            candidate_crest = out_dir / f"assets/csl-logos/{tid}.png"
            team_logo = f"assets/csl-logos/{tid}.png" if candidate_crest.is_file() else unwrap_remote_image_url(player.get("team_logo") or "")

        normalized_players.append({
            "person_id": pid,
            "person_name": player.get("person_name") or "",
            "person_en_name": player.get("person_en_name") or "",
            "position": player.get("position") or "",
            "person_logo": person_logo,
            "team_id": tid,
            "team_name": player.get("team_name") or "",
            "team_logo": team_logo,
        })

    # Write static JSON manifests
    (out_dir / "assets" / "csl-teams.json").write_text(
        json.dumps({"competition": competition, "teams": normalized_teams}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (out_dir / "assets" / "csl-players.json").write_text(
        json.dumps(
            {
                "ok": True,
                "season_id": str(competition.get("season_id") or "26322"),
                "team_count": len(normalized_teams),
                "players": normalized_players,
            },
            ensure_ascii=False,
        )
        + "\n",
        encoding="utf-8",
    )

    # Stamp build version on index.html and app.js for clean cache invalidation
    version_tag = time.strftime("%Y%m%d-%H%M%S")
    index_file = out_dir / "index.html"
    index_html = index_file.read_text(encoding="utf-8")
    index_html = re.sub(r'styles\.css\?v=[^"\']+', f"styles.css?v={version_tag}", index_html)
    index_html = re.sub(r'app\.js\?v=[^"\']+', f"app.js?v={version_tag}", index_html)
    index_file.write_text(index_html, encoding="utf-8")

    app_js_file = out_dir / "app.js"
    app_js = app_js_file.read_text(encoding="utf-8")
    app_js = re.sub(
        r'assets/csl-players\.json\?v=[^"\']+',
        f"assets/csl-players.json?v={version_tag}",
        app_js,
    )
    app_js_file.write_text(app_js, encoding="utf-8")

    # Add subpath redirect (/mvp-template/ -> ../) in case repo name differs from mvp-template
    subpath_dir = out_dir / "mvp-template"
    subpath_dir.mkdir(parents=True, exist_ok=True)
    (subpath_dir / "index.html").write_text(
        '<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8" />'
        '<meta http-equiv="refresh" content="0; url=../" />'
        "<title>MVP 海报工作台</title>"
        "<script>window.location.replace('../' + window.location.search + window.location.hash);</script>"
        "</head><body></body></html>\n",
        encoding="utf-8",
    )
    print(f"Static site built successfully at: {out_dir}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build static MVP workbench site for GitHub Pages.")
    parser.add_argument("--out", default=str(ROOT / "dist"), help="Output directory (default: dist)")
    parser.add_argument("--cache-dir", default=str(ROOT / ".avatar-cache"), help="Avatar download cache directory")
    parser.add_argument("--no-sync", action="store_true", help="Skip live Dongqiudi API sync and use bundled JSON")
    parser.add_argument("--no-avatars", action="store_true", help="Skip downloading remote player avatars")
    args = parser.parse_args()

    build_static_site(
        out_dir=Path(args.out).resolve(),
        cache_dir=Path(args.cache_dir).resolve(),
        sync_upstream=not args.no_sync,
        download_avatars=not args.no_avatars,
    )


if __name__ == "__main__":
    main()
