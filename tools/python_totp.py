import argparse
import base64
import hashlib
import hmac
import json
import os
import struct
import time
from pathlib import Path
from typing import Mapping


DEFAULT_PERIOD = 30
DEFAULT_DIGITS = 6
DEFAULT_ALGORITHM = "SHA1"


def normalize_secret(secret: str) -> str:
    normalized = "".join(secret.split()).upper()
    if not normalized:
        raise ValueError("TOTP secret is empty")
    return normalized


def read_secret(
    *,
    secret: str | None = None,
    secret_file: str | None = None,
    env: Mapping[str, str] | None = None,
) -> str:
    env = env or os.environ

    raw_secret = secret or env.get("LINUXDO_TOTP_SECRET")
    if raw_secret:
        return normalize_secret(raw_secret)

    raw_secret_file = secret_file or env.get("LINUXDO_TOTP_SECRET_FILE")
    if raw_secret_file:
        file_path = Path(raw_secret_file)
        return normalize_secret(file_path.read_text(encoding="utf-8"))

    raise ValueError("Missing TOTP secret. Set LINUXDO_TOTP_SECRET or LINUXDO_TOTP_SECRET_FILE.")


def generate_totp(
    secret: str,
    *,
    for_time: int | float | None = None,
    digits: int = DEFAULT_DIGITS,
    period: int = DEFAULT_PERIOD,
    algorithm: str = DEFAULT_ALGORITHM,
) -> str:
    if digits <= 0:
        raise ValueError("digits must be positive")
    if period <= 0:
        raise ValueError("period must be positive")

    normalized_secret = normalize_secret(secret)
    timestamp = int(time.time() if for_time is None else for_time)
    counter = timestamp // period

    key = base64.b32decode(normalized_secret, casefold=True)
    digest = hmac.new(
        key,
        struct.pack(">Q", counter),
        getattr(hashlib, algorithm.lower()),
    ).digest()

    offset = digest[-1] & 0x0F
    binary = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    token = binary % (10**digits)
    return str(token).zfill(digits)


def seconds_remaining(*, for_time: int | float | None = None, period: int = DEFAULT_PERIOD) -> int:
    if period <= 0:
        raise ValueError("period must be positive")

    timestamp = int(time.time() if for_time is None else for_time)
    elapsed = timestamp % period
    return period if elapsed == 0 else period - elapsed


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Generate the current LinuxDo TOTP code.")
    parser.add_argument("--secret", help="Base32 TOTP secret")
    parser.add_argument("--secret-file", help="Path to a file containing the Base32 TOTP secret")
    parser.add_argument("--for-time", type=int, help="Unix timestamp override for deterministic checks")
    parser.add_argument("--digits", type=int, default=DEFAULT_DIGITS, help="Number of TOTP digits")
    parser.add_argument("--period", type=int, default=DEFAULT_PERIOD, help="TOTP period in seconds")
    parser.add_argument(
        "--algorithm",
        default=DEFAULT_ALGORITHM,
        choices=["SHA1", "SHA256", "SHA512"],
        help="HMAC digest algorithm",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)

    secret = read_secret(secret=args.secret, secret_file=args.secret_file)
    generated_at = int(time.time() if args.for_time is None else args.for_time)
    code = generate_totp(
        secret,
        for_time=generated_at,
        digits=args.digits,
        period=args.period,
        algorithm=args.algorithm,
    )

    payload = {
        "code": code,
        "digits": args.digits,
        "period": args.period,
        "algorithm": args.algorithm,
        "generated_at": generated_at,
        "seconds_remaining": seconds_remaining(for_time=generated_at, period=args.period),
    }
    print(json.dumps(payload, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
