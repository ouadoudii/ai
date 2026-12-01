#!/usr/bin/env python3
import difflib
import json
from pathlib import Path
import re
import sys

FIXTURE = Path(__file__).resolve().parent / 'fixture' / 'meal-location.mjs'
OLD_LINE = '  return location.trim() || HOME;\n'
EXP = re.compile(r'(?:HOME|UNKNOWN|location(?:\.trim\(\))?(?: (?:\|\||\?\?) (?:HOME|UNKNOWN))?)')

def unique_keys(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError('duplicate key')
        obj[key] = value
    return obj

def patch(response, source):
    if not 1 <= len(response) <= 256:
        raise ValueError('invalid response length')
    obj = json.loads(response.decode('ascii'), object_pairs_hook=unique_keys)
    if type(obj) is not dict or set(obj) != {'replacement'}:
        raise ValueError('invalid response schema')
    expr = obj['replacement']
    if type(expr) is not str or EXP.fullmatch(expr) is None:
        raise ValueError('expression outside restricted grammar')
    if source != FIXTURE.read_text(encoding='utf-8') or source.count(OLD_LINE) != 1:
        raise ValueError('unexpected fixture baseline')
    updated = source.replace(OLD_LINE, '  return ' + expr + ';\n', 1)
    if updated == source:
        raise ValueError('empty patch')
    return ''.join(difflib.unified_diff(source.splitlines(keepends=True), updated.splitlines(keepends=True),
                                       fromfile='a/meal-location.mjs', tofile='b/meal-location.mjs'))

if __name__ == '__main__':
    try:
        src = Path(sys.argv[1]).read_text(encoding='utf-8')
        with Path(sys.argv[2]).open('rb') as f:
            proposal = f.read(257)
        sys.stdout.write(patch(proposal, src))
    except (OSError, UnicodeError, ValueError, IndexError, RecursionError):
        print('proposal_rejected', file=sys.stderr)
        sys.exit(1)
