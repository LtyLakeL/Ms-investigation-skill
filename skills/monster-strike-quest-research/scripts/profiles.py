"""Fixed, local definitions for optional research fields and scope aliases.

Only this module knows about individual quests. Manifests select names, never code.
"""
from dataclasses import dataclass
import re


@dataclass(frozen=True)
class Field:
    kind: type
    maximum: int | None = None

    def check(self, value):
        if type(value) is not self.kind:
            return False
        if self.kind is int:
            return value >= 0 and (self.maximum is None or value <= self.maximum)
        return True


@dataclass(frozen=True)
class Comparison:
    scope: str
    family: str = ""
    metric: str = "same_endpoint"

    def endpoint(self, events):
        """Index of the first contact in this family, including the object's identity."""
        for index, event in enumerate(events):
            kind, sep, target = event.partition(":")
            if kind == self.family and sep:
                if not target.strip():
                    raise ValueError("Endpoint event needs a target")
                return index
        return None


# V1 always counted these two fields, even on unrelated quests. Keep that
# historical contract frozen so adding a new field cannot change a v1 report.
LEGACY_FIELDS = {"initial_mines": Field(int, 4), "mines_before_book": Field(int, 4)}
FIRST_BOOK = Comparison("first_book", "book", "same_book")

PROFILES = {
    "philosophia": {
        "fields": {**LEGACY_FIELDS, "linked": Field(bool), "charge_count": Field(int, 4)},
        "scopes": {"first_book": FIRST_BOOK},
    },
    "abpisher": {
        "fields": {"cannon_bounces": Field(int), "weakpoint_unsealed": Field(bool)},
        "scopes": {},
    },
}
SPECIAL_FIELDS = {key for p in PROFILES.values() for key in p["fields"]}


class Contract:
    def __init__(self, manifest):
        version = manifest["schema"]
        if type(version) is not int or version not in (1, 2):
            raise ValueError("Unsupported schema")
        self.legacy = version == 1
        self.names = manifest.get("extensions", [])
        if self.legacy and "extensions" in manifest:
            raise ValueError("Extensions require schema 2")
        if (not isinstance(self.names, list)
                or any(not isinstance(n, str) or n not in PROFILES for n in self.names)
                or len(set(self.names)) != len(self.names)):
            raise ValueError("Expected a list of distinct registered extensions")
        self.scopes = {FIRST_BOOK.scope: FIRST_BOOK} if self.legacy else {}
        for name in self.names:
            aliases = PROFILES[name]["scopes"]
            if self.scopes.keys() & aliases.keys():
                raise ValueError("Conflicting extension scopes")
            self.scopes.update(aliases)

    def validate(self, row, unknown=None):
        """Validate both streams. Only observations contribute to missing counts."""
        if self.legacy:
            if unknown is not None:
                self._fields(row, LEGACY_FIELDS, "", unknown)
            return
        if SPECIAL_FIELDS.intersection(row):
            raise ValueError("Put quest fields under extensions.<name>")
        extra = row.get("extensions", {})
        if not isinstance(extra, dict) or extra.keys() - set(self.names):
            raise ValueError("Undeclared extensions")
        for name in self.names:
            data = extra.get(name, {})
            fields = PROFILES[name]["fields"]
            if not isinstance(data, dict) or data.keys() - fields.keys():
                raise ValueError(f"Unknown or malformed {name} fields")
            self._fields(data, fields, name + ".", unknown)

    @staticmethod
    def _fields(data, fields, prefix, unknown):
        for key, field in fields.items():
            value = data.get(key)
            if value is None:
                if unknown is not None:
                    unknown[prefix + key] += 1
            elif not field.check(value):
                raise ValueError(f"Invalid value for {prefix}{key}")

    def comparison(self, row):
        scope = row["scope"]
        if not self.legacy and scope == "until":
            family = row.get("until")
            if not isinstance(family, str) or not re.fullmatch(r"[\w-]+", family):
                raise ValueError("until needs an event family, without a target")
            return Comparison(scope, family)
        if not self.legacy and "until" in row:
            raise ValueError("Only scope=until accepts an until field")
        if scope in ("turn", "segment", "prefix"):
            return Comparison(scope)
        if scope not in self.scopes:
            raise ValueError("Invalid or disabled comparison scope")
        return self.scopes[scope]
