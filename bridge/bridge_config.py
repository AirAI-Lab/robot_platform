#!/usr/bin/env python3
"""Shared configuration validation for carrier bridges."""

from __future__ import annotations

import ipaddress
import json
import re
from collections.abc import Mapping
from pathlib import Path
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PROFILE = "robot-dog"
PROFILE_NAME_PATTERN = re.compile(r"[a-z][a-z0-9-]*")
PLACEHOLDER_HOSTS = {
    "",
    "<cloud-host>",
    "<cloud-ip>",
    "<edge-host>",
    "<edge-ip>",
    "<robot-host>",
    "<robot-ip>",
    "cloud.example.com",
    "edge.example.com",
    "robot.example.com",
    "not-set",
}
HOSTNAME_LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", re.IGNORECASE)
REQUIRED_ENDPOINT_GROUPS = {
    "state": {
        "login",
        "health",
        "platform",
        "readiness",
        "telemetry",
        "video",
        "ai",
        "gnss",
        "autonomy",
    },
    "cloud": {"register", "heartbeat"},
}


class ConfigurationError(ValueError):
    """Raised when bridge runtime configuration is missing or invalid."""


def profile_name(value: str | None) -> str:
    profile = value or DEFAULT_PROFILE
    if not PROFILE_NAME_PATTERN.fullmatch(profile):
        raise ConfigurationError(
            f"Invalid ROBOT_PLATFORM_PROFILE: {profile!r}; expected lowercase letters, digits, or '-'"
        )
    return profile


def default_endpoint_map_path(profile: str | None = None) -> Path:
    return ROOT / "profiles" / profile_name(profile) / "endpoints.json"


def resolve_endpoint_map_path(settings: Mapping[str, str]) -> Path:
    explicit = settings.get("ROBOT_ENDPOINT_MAP_PATH", "").strip()
    if explicit:
        path = Path(explicit).expanduser()
        return path if path.is_absolute() else ROOT / path
    return default_endpoint_map_path(settings.get("ROBOT_PLATFORM_PROFILE"))


def validate_endpoint_url(
    setting: str,
    value: str,
    *,
    allowed_schemes: frozenset[str] | set[str],
) -> str:
    """Validate a caller-supplied endpoint without silently falling back."""

    candidate = (value or "").strip()
    if not candidate:
        raise ConfigurationError(f"Missing required setting: {setting}")
    if "<" in candidate or ">" in candidate:
        raise ConfigurationError(f"Invalid {setting}: replace the placeholder with a real endpoint")

    parsed = urlsplit(candidate)
    if parsed.scheme.lower() not in allowed_schemes:
        schemes = ", ".join(sorted(allowed_schemes))
        raise ConfigurationError(f"Invalid {setting}: expected {schemes} URL, got {candidate!r}")
    if parsed.username or parsed.password:
        raise ConfigurationError(f"Invalid {setting}: credentials must be provided by the secret store")
    if parsed.query or parsed.fragment:
        raise ConfigurationError(f"Invalid {setting}: query strings and fragments are not supported")

    hostname = parsed.hostname or ""
    if hostname.lower() in PLACEHOLDER_HOSTS:
        raise ConfigurationError(f"Invalid {setting}: endpoint host is missing or still a placeholder")
    if not (1 <= len(hostname) <= 253 and all(HOSTNAME_LABEL.fullmatch(label) for label in hostname.split("."))):
        raise ConfigurationError(f"Invalid {setting}: {hostname!r} is not a valid hostname or IP address")
    try:
        port = parsed.port
    except ValueError as error:
        raise ConfigurationError(f"Invalid {setting}: port is not a number") from error
    if port is not None and not 1 <= port <= 65535:
        raise ConfigurationError(f"Invalid {setting}: port must be between 1 and 65535")

    # DNS names are valid; when the host is an IP literal, reject unusable addresses.
    looks_like_ipv4 = hostname.count(".") == 3 and all(part.isdigit() for part in hostname.split("."))
    if looks_like_ipv4:
        try:
            address = ipaddress.IPv4Address(hostname)
        except ValueError as error:
            raise ConfigurationError(f"Invalid {setting}: {hostname!r} is not a valid IPv4 address") from error
    else:
        try:
            address = ipaddress.ip_address(hostname)
        except ValueError:
            address = None
    if address is not None and (
        address.is_unspecified
        or address.is_multicast
        or address.is_reserved
    ):
        raise ConfigurationError(
            f"Invalid {setting}: {hostname} is not a usable client endpoint address"
        )
    return candidate


def require_settings(settings: Mapping[str, str], keys: tuple[str, ...]) -> None:
    missing = [key for key in keys if not settings.get(key, "").strip()]
    if missing:
        raise ConfigurationError(
            "Missing required settings: "
            + ", ".join(missing)
            + "; set them in the carrier profile runtime.env or process environment"
        )


def load_endpoint_map(path: Path | str) -> dict[str, dict[str, str]]:
    endpoint_path = Path(path).expanduser()
    try:
        payload = json.loads(endpoint_path.read_text(encoding="utf-8"))
    except FileNotFoundError as error:
        raise ConfigurationError(f"Endpoint map not found: {endpoint_path}") from error
    except (OSError, json.JSONDecodeError) as error:
        raise ConfigurationError(f"Invalid endpoint map {endpoint_path}: {error}") from error

    if not isinstance(payload, dict) or payload.get("schema_version") != "robot_platform.endpoints.v1":
        raise ConfigurationError("Endpoint map schema_version must be robot_platform.endpoints.v1")

    groups: dict[str, dict[str, str]] = {}
    for group, required_keys in REQUIRED_ENDPOINT_GROUPS.items():
        values = payload.get(group)
        if not isinstance(values, dict):
            raise ConfigurationError(f"Endpoint map is missing group: {group}")
        missing = sorted(required_keys - values.keys())
        if missing:
            raise ConfigurationError(f"Endpoint map group {group} is missing: {', '.join(missing)}")
        rendered: dict[str, str] = {}
        for name, endpoint in values.items():
            if not isinstance(endpoint, str) or not endpoint.startswith("/"):
                raise ConfigurationError(f"Endpoint {group}.{name} must be an absolute path")
            rendered[str(name)] = endpoint
        groups[group] = rendered
    return groups
