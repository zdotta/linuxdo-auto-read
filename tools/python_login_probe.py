import argparse
import http.cookiejar
import importlib.util
import json
import os
import tempfile
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from typing import Any
from urllib import error as urllib_error
from urllib import parse as urllib_parse
from urllib import request as urllib_request


REDACTED = "<redacted>"


def _load_python_totp_module():
    module_path = Path(__file__).with_name("python_totp.py")
    spec = importlib.util.spec_from_file_location("python_totp", module_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Unable to load python_totp.py from {module_path}")

    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def matches_host(domain: str | None, hostname: str | None) -> bool:
    if not domain or not hostname:
        return False
    normalized = domain.lstrip(".").lower()
    host = hostname.lower()
    return host == normalized or host.endswith(f".{normalized}")


class _FormCollector(HTMLParser):
    def __init__(self):
        super().__init__()
        self.csrf_token = ""
        self.forms: list[dict[str, Any]] = []
        self._current_form: dict[str, Any] | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]):
        attributes = {key: value or "" for key, value in attrs}

        if tag == "meta":
            if attributes.get("name") == "csrf-token" and attributes.get("content"):
                self.csrf_token = attributes["content"]
            return

        if tag == "form":
            self._current_form = {
                "action": attributes.get("action", ""),
                "inputs": [],
            }
            return

        if tag == "input" and self._current_form is not None:
            self._current_form["inputs"].append(
                {
                    "name": attributes.get("name", ""),
                    "type": (attributes.get("type") or "text").lower(),
                    "value": attributes.get("value", ""),
                }
            )

    def handle_endtag(self, tag: str):
        if tag == "form" and self._current_form is not None:
            self.forms.append(self._current_form)
            self._current_form = None


def _collect_forms(html: str) -> _FormCollector:
    collector = _FormCollector()
    collector.feed(html)
    return collector


def _absolute_action(base_url: str, action: str) -> str:
    return urllib_parse.urljoin(base_url.rstrip("/") + "/", action or "/session")


def parse_login_form(html: str, base_url: str) -> dict[str, Any]:
    collector = _collect_forms(html)
    if not collector.forms:
        raise ValueError("Login page does not contain a form")

    form = collector.forms[0]
    hidden_fields = {
        item["name"]: item["value"]
        for item in form["inputs"]
        if item["name"] and item["type"] == "hidden"
    }
    csrf_token = collector.csrf_token or hidden_fields.get("authenticity_token", "")
    return {
        "action": _absolute_action(base_url, form.get("action", "")),
        "csrf_token": csrf_token,
        "hidden_fields": hidden_fields,
    }


def parse_second_factor_form(html: str, base_url: str) -> dict[str, Any] | None:
    collector = _collect_forms(html)
    for form in collector.forms:
        token_field_name = None
        hidden_fields: dict[str, str] = {}
        for item in form["inputs"]:
            name = item.get("name", "")
            input_type = item.get("type", "text")
            if name and input_type == "hidden":
                hidden_fields[name] = item.get("value", "")
            if name and input_type != "hidden" and any(flag in name.lower() for flag in ("factor", "otp", "token")):
                token_field_name = name
        if token_field_name:
            return {
                "action": _absolute_action(base_url, form.get("action", "")),
                "token_field_name": token_field_name,
                "hidden_fields": hidden_fields,
            }
    return None


def normalize_same_site(value: str | None) -> str:
    normalized = (value or "Lax").strip().lower()
    if normalized == "strict":
        return "Strict"
    if normalized == "none":
        return "None"
    return "Lax"


def cookiejar_to_storage_state(cookie_jar: http.cookiejar.CookieJar, base_url: str) -> dict[str, Any]:
    hostname = urllib_parse.urlparse(base_url).hostname or ""
    cookies = []
    for cookie in cookie_jar:
        if not matches_host(cookie.domain, hostname):
            continue

        rest = {str(key).lower(): value for key, value in cookie._rest.items()}
        cookies.append(
            {
                "name": cookie.name,
                "value": cookie.value,
                "domain": cookie.domain or hostname,
                "path": cookie.path or "/",
                "expires": cookie.expires if cookie.expires is not None else -1,
                "httpOnly": "httponly" in rest,
                "secure": bool(cookie.secure),
                "sameSite": normalize_same_site(rest.get("samesite")),
            }
        )

    return {
        "cookies": cookies,
        "origins": [],
    }


def sanitize_report(value: Any, *, key: str | None = None) -> Any:
    sensitive_keys = {
        "password",
        "totpsecret",
        "totp_secret",
        "cookievalue",
        "cookie_value",
        "value",
    }

    if isinstance(value, dict):
        return {item_key: sanitize_report(item_value, key=item_key) for item_key, item_value in value.items()}

    if isinstance(value, list):
        return [sanitize_report(item, key=key) for item in value]

    if key and key.lower() in sensitive_keys:
        return REDACTED

    return value


def atomic_write_json(file_path: str | Path, payload: dict[str, Any]):
    target = Path(file_path)
    target.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.NamedTemporaryFile("w", delete=False, dir=target.parent, encoding="utf-8") as handle:
        json.dump(payload, handle, ensure_ascii=False, indent=2)
        temp_name = handle.name

    Path(temp_name).replace(target)


def write_probe_outputs(
    *,
    report_path: str | Path,
    session_path: str | Path,
    report: dict[str, Any],
    storage_state: dict[str, Any] | None,
    validated_username: str | None,
):
    sanitized = sanitize_report(report)
    atomic_write_json(report_path, sanitized)

    if validated_username and storage_state is not None:
        atomic_write_json(session_path, storage_state)


def read_string(value: str | None) -> str | None:
    if not isinstance(value, str):
        return None
    trimmed = value.strip()
    return trimmed if trimmed else None


def load_probe_config(env: dict[str, str] | None = None) -> dict[str, Any]:
    env = env or dict(os.environ)

    base_url = (read_string(env.get("LINUXDO_BASE_URL")) or "https://linux.do").rstrip("/")
    data_dir = Path(read_string(env.get("DATA_DIR")) or "/app/data")

    session_file_value = read_string(env.get("SESSION_FILE"))
    if session_file_value:
        session_path = Path(session_file_value)
        if not session_path.is_absolute():
            session_path = data_dir / session_path
    else:
        session_path = data_dir / "linuxdo-storage-state.json"

    report_file_value = read_string(env.get("PYTHON_LOGIN_PROBE_REPORT"))
    report_path = Path(report_file_value) if report_file_value else Path.cwd() / "output" / "python-login-probe.json"

    return {
        "base_url": base_url,
        "username": read_string(env.get("LINUXDO_USERNAME")),
        "password": read_string(env.get("LINUXDO_PASSWORD")),
        "session_path": session_path,
        "report_path": report_path,
        "totp_secret": read_string(env.get("LINUXDO_TOTP_SECRET")),
        "totp_secret_file": read_string(env.get("LINUXDO_TOTP_SECRET_FILE")),
    }


def build_headers(base_url: str, csrf_token: str = "") -> dict[str, str]:
    headers = {
        "Referer": f"{base_url}/login",
        "User-Agent": "python-login-probe/1.0",
    }
    if csrf_token:
        headers["X-CSRF-Token"] = csrf_token
    return headers


def build_opener(cookie_jar: http.cookiejar.CookieJar | None = None):
    cookie_jar = cookie_jar or http.cookiejar.CookieJar()
    return urllib_request.build_opener(urllib_request.HTTPCookieProcessor(cookie_jar))


def perform_request(
    opener,
    url: str,
    *,
    method: str = "GET",
    headers: dict[str, str] | None = None,
    form: dict[str, str] | None = None,
    timeout: int = 30,
) -> dict[str, Any]:
    request_data = None
    request_headers = dict(headers or {})
    if form is not None:
        request_data = urllib_parse.urlencode(form).encode("utf-8")
        request_headers.setdefault("Content-Type", "application/x-www-form-urlencoded")

    request = urllib_request.Request(url, data=request_data, headers=request_headers, method=method)

    try:
        with opener.open(request, timeout=timeout) as response:
            body = response.read().decode("utf-8", errors="replace")
            return {
                "status_code": response.getcode(),
                "body": body,
                "headers": dict(response.headers.items()),
                "url": response.geturl(),
            }
    except urllib_error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        return {
            "status_code": exc.code,
            "body": body,
            "headers": dict(exc.headers.items()),
            "url": exc.geturl(),
        }


def validate_current_user(opener, base_url: str) -> dict[str, Any]:
    response = perform_request(
        opener,
        urllib_parse.urljoin(base_url.rstrip("/") + "/", "session/current.json"),
        method="GET",
        headers={"User-Agent": "python-login-probe/1.0"},
    )

    username = None
    if response["status_code"] == 200:
        try:
            payload = json.loads(response["body"])
            username = payload.get("current_user", {}).get("username")
        except json.JSONDecodeError:
            username = None

    return {
        "status_code": response["status_code"],
        "username": username,
    }


def iter_totp_candidates(secret: str, *, now: int | None = None) -> list[str]:
    totp = _load_python_totp_module()
    timestamp = int(now if now is not None else __import__("time").time())
    candidates = []
    for offset in (0, -30, 30):
        candidate = totp.generate_totp(secret, for_time=timestamp + offset)
        if candidate not in candidates:
            candidates.append(candidate)
    return candidates


def run_probe(config: dict[str, Any] | None = None) -> dict[str, Any]:
    config = config or load_probe_config()
    report = {
        "checkedAt": datetime.now(timezone.utc).isoformat(),
        "baseUrl": config["base_url"],
        "steps": {},
        "used2fa": False,
        "username": None,
        "cookieNames": [],
        "cookieCount": 0,
        "sessionFile": str(config["session_path"]),
        "sessionWritten": False,
        "failureReason": None,
    }

    storage_state = None
    validated_username = None

    try:
        if not config.get("username") or not config.get("password"):
            raise ValueError("Missing LINUXDO_USERNAME or LINUXDO_PASSWORD")

        cookie_jar = http.cookiejar.CookieJar()
        opener = build_opener(cookie_jar)

        login_response = perform_request(
            opener,
            urllib_parse.urljoin(config["base_url"].rstrip("/") + "/", "login"),
            method="GET",
            headers={"User-Agent": "python-login-probe/1.0"},
        )
        report["steps"]["getLogin"] = {"statusCode": login_response["status_code"]}
        login_snapshot = parse_login_form(login_response["body"], config["base_url"])

        primary_response = perform_request(
            opener,
            login_snapshot["action"],
            method="POST",
            headers=build_headers(config["base_url"], login_snapshot["csrf_token"]),
            form={
                **login_snapshot["hidden_fields"],
                "login": config["username"],
                "password": config["password"],
            },
        )
        report["steps"]["postPrimary"] = {"statusCode": primary_response["status_code"]}

        validation = validate_current_user(opener, config["base_url"])
        report["steps"]["validateCurrentUser"] = {"statusCode": validation["status_code"]}

        if validation["username"]:
            validated_username = validation["username"]
        else:
            second_factor_form = parse_second_factor_form(primary_response["body"], config["base_url"])
            if second_factor_form is None:
                login_retry = perform_request(
                    opener,
                    urllib_parse.urljoin(config["base_url"].rstrip("/") + "/", "login"),
                    method="GET",
                    headers={"User-Agent": "python-login-probe/1.0"},
                )
                second_factor_form = parse_second_factor_form(login_retry["body"], config["base_url"])

            if second_factor_form is None:
                snippet = primary_response["body"].strip().replace("\r", " ").replace("\n", " ")[:300]
                raise ValueError(snippet or "Primary login did not create a valid session")

            report["used2fa"] = True
            totp = _load_python_totp_module()
            secret = totp.read_secret(
                secret=config.get("totp_secret"),
                secret_file=config.get("totp_secret_file"),
                env={},
            )

            second_factor_status = []
            for candidate in iter_totp_candidates(secret):
                form = dict(second_factor_form["hidden_fields"])
                form[second_factor_form["token_field_name"]] = candidate
                form.setdefault("password", config["password"])

                second_factor_response = perform_request(
                    opener,
                    second_factor_form["action"],
                    method="POST",
                    headers=build_headers(config["base_url"], login_snapshot["csrf_token"]),
                    form=form,
                )
                second_factor_status.append(second_factor_response["status_code"])

                validation = validate_current_user(opener, config["base_url"])
                report["steps"]["validateCurrentUser"] = {"statusCode": validation["status_code"]}
                if validation["username"]:
                    validated_username = validation["username"]
                    break

            report["steps"]["postSecondFactor"] = {"statusCodes": second_factor_status}
            if not validated_username:
                raise ValueError("Second-factor submission did not create a valid session")

        storage_state = cookiejar_to_storage_state(cookie_jar, config["base_url"])
        report["username"] = validated_username
        report["cookieNames"] = [cookie["name"] for cookie in storage_state["cookies"]]
        report["cookieCount"] = len(storage_state["cookies"])

        write_probe_outputs(
            report_path=config["report_path"],
            session_path=config["session_path"],
            report=report,
            storage_state=storage_state,
            validated_username=validated_username,
        )
        report["sessionWritten"] = True
        return report
    except Exception as exc:
        report["failureReason"] = str(exc)
        write_probe_outputs(
            report_path=config["report_path"],
            session_path=config["session_path"],
            report=report,
            storage_state=storage_state,
            validated_username=None,
        )
        return report


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Probe LinuxDo login with Python and export storageState.")
    parser.add_argument("--base-url", help="Override LINUXDO_BASE_URL")
    parser.add_argument("--session-file", help="Override SESSION_FILE")
    parser.add_argument("--report-file", help="Override the probe report output file")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    config = load_probe_config()
    if args.base_url:
        config["base_url"] = args.base_url.rstrip("/")
    if args.session_file:
        config["session_path"] = Path(args.session_file)
    if args.report_file:
        config["report_path"] = Path(args.report_file)

    result = run_probe(config)
    print(json.dumps(sanitize_report(result), ensure_ascii=False))
    return 0 if result.get("username") else 1


if __name__ == "__main__":
    raise SystemExit(main())
