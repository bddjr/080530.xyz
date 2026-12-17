"""Rebuild the IE compatibility page's embedded IANA time-zone rules.

Run `python scripts/build_timezones.py` from the repository root after
installing tzdata (`python -m pip install tzdata`). The script verifies the
generated transitions and future POSIX rules against tzdata before replacing
the generated block in website/ie/js/main.js.
"""
from __future__ import annotations

import calendar
import datetime as dt
import json
from pathlib import Path
import re
import struct

import tzdata
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
HTML = ROOT / "website" / "ie" / "index.html"
MAIN_JS = ROOT / "website" / "ie" / "js" / "main.js"
TZDATA_ROOT = Path(tzdata.__file__).resolve().parent / "zoneinfo"

BEGIN = "// BEGIN GENERATED TIME ZONE DATA"
END = "// END GENERATED TIME ZONE DATA"
EPOCH = dt.datetime(1970, 1, 1, tzinfo=dt.timezone.utc)
FIRST_ALLOWED_YEAR = 1583


def options_from_html():
    html = HTML.read_text(encoding="utf-8")
    zones = re.findall(r'<option value="([^"]+)"', html)
    if len(zones) != len(set(zones)):
        raise SystemExit("Duplicate time-zone options in website/ie/index.html")
    return zones


def parse_name(text, pos):
    if text[pos] == "<":
        end = text.index(">", pos)
        return text[pos + 1:end], end + 1
    end = pos
    while end < len(text) and text[end].isalpha():
        end += 1
    if end - pos < 3:
        raise ValueError(f"Invalid POSIX TZ abbreviation in {text!r}")
    return text[pos:end], end


def parse_hms(text, pos):
    start = pos
    if pos < len(text) and text[pos] in "+-":
        pos += 1
    digits = pos
    while pos < len(text) and text[pos].isdigit():
        pos += 1
    if pos == digits:
        raise ValueError(f"Expected a POSIX TZ offset in {text!r}")
    hours = int(text[digits:pos])
    minutes = seconds = 0
    if pos < len(text) and text[pos] == ":":
        pos += 1
        digits = pos
        while pos < len(text) and text[pos].isdigit():
            pos += 1
        minutes = int(text[digits:pos])
        if pos < len(text) and text[pos] == ":":
            pos += 1
            digits = pos
            while pos < len(text) and text[pos].isdigit():
                pos += 1
            seconds = int(text[digits:pos])
    value = hours * 3600 + minutes * 60 + seconds
    return (-value if text[start] == "-" else value), pos


def parse_rule(text, pos):
    if text[pos] != "M":
        raise ValueError(f"Only month-week-weekday POSIX TZ rules are supported: {text!r}")
    pos += 1
    parts = []
    for index in range(3):
        end = pos
        while end < len(text) and text[end].isdigit():
            end += 1
        parts.append(int(text[pos:end]))
        pos = end
        if index < 2:
            if text[pos] != ".":
                raise ValueError(f"Invalid month-week-weekday rule in {text!r}")
            pos += 1
    month, week, weekday = parts
    if not (1 <= month <= 12 and 1 <= week <= 5 and 0 <= weekday <= 6):
        raise ValueError(f"Invalid month-week-weekday rule in {text!r}")
    seconds = 2 * 3600
    if pos < len(text) and text[pos] == "/":
        seconds, pos = parse_hms(text, pos + 1)
    return (month, week, weekday, seconds), pos


def parse_posix_tz(text):
    """Return (standard offset, DST offset, start rule, end rule).

    Offsets are seconds east of UTC. A fixed zone has no DST offset/rules.
    """
    _, pos = parse_name(text, 0)
    standard, pos = parse_hms(text, pos)
    standard = -standard  # POSIX offsets are positive west of UTC.
    if pos == len(text):
        return (standard, None, None, None)
    _, pos = parse_name(text, pos)
    if pos < len(text) and text[pos] != ",":
        daylight, pos = parse_hms(text, pos)
        daylight = -daylight
    else:
        daylight = standard + 3600
    if text[pos] != ",":
        raise ValueError(f"Missing POSIX TZ rule separator in {text!r}")
    start, pos = parse_rule(text, pos + 1)
    if text[pos] != ",":
        raise ValueError(f"Missing POSIX TZ rule separator in {text!r}")
    end, pos = parse_rule(text, pos + 1)
    if pos != len(text):
        raise ValueError(f"Trailing characters in POSIX TZ rule {text!r}")
    return (standard, daylight, start, end)


def read_tzif(name):
    data = (TZDATA_ROOT / name).read_bytes()
    if data[:4] != b"TZif" or data[4:5] not in (b"2", b"3"):
        raise ValueError(f"Expected a TZif v2/v3 file for {name}")

    def read_block(pos, width):
        isgmt, isstd, leap, time_count, type_count, char_count = struct.unpack_from(">6I", data, pos + 20)
        start = pos + 44
        times = [
            int.from_bytes(data[start + i * width:start + (i + 1) * width], "big", signed=True)
            for i in range(time_count)
        ]
        cursor = start + time_count * width
        indexes = list(data[cursor:cursor + time_count])
        cursor += time_count
        types = []
        for index in range(type_count):
            offset, isdst, abbreviation = struct.unpack_from(">iBB", data, cursor + index * 6)
            types.append((offset, isdst, abbreviation))
        cursor += type_count * 6 + char_count + leap * (width + 4) + isstd + isgmt
        return cursor, times, [types[index][0] for index in indexes]

    end, _, _ = read_block(0, 4)
    end, times, offsets = read_block(end, 8)
    footer_lines = data[end:].decode("ascii").strip().splitlines()
    if not footer_lines:
        raise ValueError(f"Missing POSIX TZ footer for {name}")
    return times, offsets, parse_posix_tz(footer_lines[-1])


def offset_at(name, timestamp):
    instant = EPOCH + dt.timedelta(seconds=timestamp)
    return int(instant.astimezone(ZoneInfo(name)).utcoffset().total_seconds())


def rule_wall(year, rule):
    month, week, weekday, seconds = rule
    first_weekday = (dt.date(year, month, 1).weekday() + 1) % 7
    day = 1 + (weekday - first_weekday + 7) % 7 + (week - 1) * 7
    if day > calendar.monthrange(year, month)[1]:
        day -= 7
    midnight = dt.datetime(year, month, day, tzinfo=dt.timezone.utc)
    return int((midnight - EPOCH).total_seconds()) + seconds


def rule_offset(timestamp, rule):
    standard, daylight, start, end = rule
    if daylight is None:
        return standard
    year = (EPOCH + dt.timedelta(seconds=timestamp + standard)).year
    latest = -10**30
    is_daylight = False
    for sample_year in (year - 1, year, year + 1):
        transition = rule_wall(sample_year, start) - standard
        if latest < transition <= timestamp:
            latest, is_daylight = transition, True
        transition = rule_wall(sample_year, end) - daylight
        if latest < transition <= timestamp:
            latest, is_daylight = transition, False
    return daylight if is_daylight else standard


def build_zone(name):
    transitions, offsets, rule = read_tzif(name)
    first_allowed = int((dt.datetime(FIRST_ALLOWED_YEAR, 1, 1, tzinfo=dt.timezone.utc) - EPOCH).total_seconds())
    initial = offset_at(name, first_allowed)
    pairs = [(time, offset) for time, offset in zip(transitions, offsets) if time >= first_allowed]
    if not pairs:
        pairs = []

    previous_time = None
    for index, (time, offset) in enumerate(pairs):
        if previous_time is not None and time <= previous_time:
            raise AssertionError(f"{name}: transition times are not strictly increasing")
        previous_time = time
        before = initial if index == 0 else pairs[index - 1][1]
        if offset_at(name, time - 1) != before or offset_at(name, time) != offset:
            raise AssertionError(f"{name}: embedded transition mismatch at {time}")
        # Explicit rules must agree with the POSIX footer once the table ends.
        if index == len(pairs) - 1 and rule_offset(time, rule) != offset:
            raise AssertionError(f"{name}: footer rule disagrees with final transition")

    # Check both hemispheres and large future years against tzdata's own rules.
    future_years = [2038, 2050, 2100, 2200, 2400, 9998]
    for year in future_years:
        for month in (1, 4, 7, 10):
            stamp = int((dt.datetime(year, month, 15, 12, tzinfo=dt.timezone.utc) - EPOCH).total_seconds())
            if pairs and stamp < pairs[-1][0]:
                continue
            if offset_at(name, stamp) != rule_offset(stamp, rule):
                raise AssertionError(f"{name}: future rule mismatch at {year}-{month:02d}-15")

    flat = []
    for time, offset in pairs:
        flat.extend((time, offset))
    standard, daylight, start, end = rule
    if daylight is None:
        encoded_rule = [standard]
    else:
        encoded_rule = [standard, daylight, list(start), list(end)]
    return [initial, flat, encoded_rule]


def render_block(zones, compiled):
    lines = [
        BEGIN,
        f"// Generated by scripts/build_timezones.py from IANA tzdata {tzdata.__version__}. Do not edit by hand.",
        "var ieTimeZoneData = {",
        f'"tzdata":"{tzdata.__version__}",',
        '"zones":{',
    ]
    for index, name in enumerate(zones):
        comma = "," if index < len(zones) - 1 else ""
        entry = json.dumps(compiled[name], ensure_ascii=True, separators=(",", ":"))
        lines.append(json.dumps(name) + ":" + entry + comma)
    lines.extend(["}", "};", END])
    return "\n".join(lines)


def main():
    zones = options_from_html()
    compiled = {name: build_zone(name) for name in zones}
    block = render_block(zones, compiled)
    source = MAIN_JS.read_bytes().decode("utf-8")
    if BEGIN in source or END in source:
        if source.count(BEGIN) != 1 or source.count(END) != 1:
            raise SystemExit("Generated time-zone markers are missing or duplicated in main.js")
        start = source.index(BEGIN)
        finish = source.index(END, start) + len(END)
        updated = source[:start] + block + source[finish:]
    else:
        updated = block + "\n\n" + source
    MAIN_JS.write_bytes(updated.encode("utf-8"))
    transitions = sum(len(compiled[name][1]) // 2 for name in zones)
    print(f"IE time zones OK: tzdata {tzdata.__version__}, {len(zones)} zones, "
          f"{transitions} transitions, {len(block.encode('utf-8'))} generated bytes.")


if __name__ == "__main__":
    main()
