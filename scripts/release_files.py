"""Keep authoring files and local evidence out of the public runtime archive."""
from pathlib import Path
import json
import re

_rules = json.loads(Path(__file__).with_name('private-runtime-files.json').read_text())
_excluded = [re.compile(pattern, re.I) for pattern in _rules['excludePatterns']]


def public_runtime_file(relative):
    name = str(relative).replace('\\', '/')
    while name.lower().endswith(('.br', '.gz')):
        name = name.rsplit('.', 1)[0]
    return not any(pattern.search(name) for pattern in _excluded)
