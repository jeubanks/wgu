"""MkDocs hook: add ?v=<content hash> to the site's own CSS and JS URLs.

GitHub Pages lets browsers keep a file for 10 minutes. Without a version in the
URL, a browser can pair a fresh page with a cached script, or a cached page with
a fresh script, right after a deploy: a page's data and the script that reads it
then don't match. With the hash, each page asks for exactly the scripts it was
built with. The hash changes only when the file does, so unchanged files stay cached.
"""
import hashlib
import re
from pathlib import Path

# src="../javascripts/site.js" or href="stylesheets/wgu.css", as MkDocs writes them.
ASSET = re.compile(r'(\b(?:src|href)="(?:\.\./)*)((?:javascripts|stylesheets)/[\w.-]+\.(?:js|css))"')

_docs = None
_hashes = {}


def on_config(config, **kwargs):
    global _docs
    _docs = Path(config.docs_dir)
    _hashes.clear()  # files may change between builds under `mkdocs serve`


def _version(rel):
    if rel not in _hashes:
        path = _docs / rel
        _hashes[rel] = hashlib.sha256(path.read_bytes()).hexdigest()[:10] if path.is_file() else None
    return _hashes[rel]


def on_post_page(output, page, config, **kwargs):
    def versioned(m):
        v = _version(m[2])
        return f'{m[1]}{m[2]}?v={v}"' if v else m[0]
    return ASSET.sub(versioned, output)
