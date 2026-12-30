#!/usr/bin/env python3
"""Packs the dashboard's data files into data.enc.json, encrypted with AES-GCM.

usage: CP_PASSWORD=... python3 tools/build_data.py <data folder> <output file>

The data folder holds one file per dataset (lucid.csv, news.json, ai.json, couch.csv,
couch_bt_bots.csv, couch_bt_months.csv, roth_activity.csv, roth_holdings.csv,
roth_snapshots.csv) and optionally trades.json / journal.json ({id: record}).
"""
import base64, json, os, sys, datetime
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes

IDS = ['lucid', 'news', 'ai', 'couch', 'couch_bt_bots', 'couch_bt_months',
       'roth_activity', 'roth_holdings', 'roth_snapshots']


def main(folder, out):
    password = os.environ.get('CP_PASSWORD')
    if not password:
        sys.exit('set CP_PASSWORD')
    at = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    datasets = {}
    for i in IDS:
        for ext, fmt in (('.csv', 'csv'), ('.json', 'json')):
            p = os.path.join(folder, i + ext)
            if os.path.exists(p):
                text = open(p, encoding='utf-8').read()
                if fmt == 'json':
                    json.loads(text)  # must parse
                datasets[i] = {'text': text, 'meta': {'source': {'format': fmt, 'kind': 'file', 'name': i + ext, 'url': '/_blob/' + i}, 'updated': {'at': at, 'by': 'Couch Potato phone app'}}}
                break
    bundle = {'at': at, 'datasets': datasets}
    for col in ('trades', 'journal'):
        p = os.path.join(folder, col + '.json')
        bundle[col] = json.load(open(p)) if os.path.exists(p) else {}
    salt, iv = os.urandom(16), os.urandom(12)
    key = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=250000).derive(password.encode())
    ct = AESGCM(key).encrypt(iv, json.dumps(bundle, separators=(',', ':')).encode(), None)
    enc = lambda b: base64.b64encode(b).decode()
    json.dump({'v': 1, 'salt': enc(salt), 'iv': enc(iv), 'ct': enc(ct)}, open(out, 'w'))
    print('wrote', out, 'datasets:', ', '.join(sorted(datasets)), 'at', at)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
