"""MkDocs hook: step-through code traces (walkthroughs and fill-in practice).

A page marks a trace with an HTML comment, the code GitHub shows, and a closing
comment:

    <!-- trace
    title: A while loop
    mode: practice
    python:
    total = 0
    k = 1
    while k <= 7:
        total = total + k
        k = k + 3
    print(total)
    -->
    ```
    total = 0
    k = 1
    while k <= 7
       total = total + k
       k = k + 3
    output total
    ```
    <!-- /trace -->

At build time this hook RUNS the code and records every step: the line, each
variable's value after it, the output, and the call stack. The values on the
page therefore always match the code. docs/javascripts/trace.js plays the steps.

Lines in the comment (all optional):

- `title: Text` heads the box.
- `mode: walk` (default) steps through with Back and Next. `mode: practice`
  asks for each new value before showing it.
- `python:` starts the Python that is run; it lasts to the end of the comment.
  It must have exactly one line per line of the code block shown, in the same
  order. Leave it out when the code block is already Python.
- `call: Factorial(3)` is evaluated after the code is defined. Use it to trace
  a function. Only the function's own steps are shown.
- `watch: total k` picks the variables to show, in that order. By default every
  variable is shown, in order of first use.
- `array: items` draws that list as a row of cells. `pointers: low mid high`
  labels the cells those index variables point at. `range: low high` fades
  the cells outside low..high.
- `variant: 7 -> 9; 3 -> 2` adds a second version with those numbers swapped
  in (whole numbers only, in the shown code, the Python, and the call).
  `variant: call = search([2, 8, 15], 8)` keeps the code and changes the call.
  Each `variant:` line adds one. Readers switch with "Try other numbers".

`print` is the only way to produce output. Code can't import anything.
"""
import ast
import copy
import html
import json
import re
import sys

from mkdocs.exceptions import PluginError

BLOCK = re.compile(
    r"^(?P<indent>[ \t]*)<!-- trace\n(?P<spec>.*?)^[ \t]*-->\n"
    r"(?P<body>.*?)^[ \t]*<!-- /trace -->[ \t]*$", re.M | re.S)
FENCE = re.compile(r"^[ \t]*```[^\n]*\n(?P<code>.*?)^[ \t]*```[ \t]*$", re.M | re.S)
MAX_STEPS = 400
FILENAME = "<trace>"
_SAFE = {n: __builtins__[n] if isinstance(__builtins__, dict) else getattr(__builtins__, n)
         for n in ("len", "range", "min", "max", "abs", "sum", "int", "str", "float", "bool",
                   "list", "dict", "set", "tuple", "sorted", "reversed", "enumerate", "zip",
                   "True", "False", "None", "isinstance", "RecursionError", "Exception")}


def _plain(value):
    """A JSON-safe copy of a variable's value, or None if it shouldn't be shown."""
    if isinstance(value, bool) or value is None or isinstance(value, (int, float, str)):
        return value
    if isinstance(value, (list, tuple)):
        return [_plain(v) for v in value]
    if isinstance(value, dict):
        return {"__dict__": [[_plain(k), _plain(v)] for k, v in value.items()]}
    if isinstance(value, (set, frozenset)):
        return {"__set__": sorted((_plain(v) for v in value), key=repr)}
    return {"__repr__": type(value).__name__}


def _shown(value):
    return not (callable(value) or isinstance(value, type(sys)))


def _run(source, call, where):
    """Run the code and return its steps (see trace.js for the shape)."""
    def fail(why):
        raise PluginError(f"{where}: trace: {why}")

    try:
        tree = ast.parse(source, FILENAME)
        code = compile(tree, FILENAME, "exec")
    except SyntaxError as e:
        fail(f"the Python doesn't parse: {e}")
    tests, loops, defs = {}, {}, set()
    for node in ast.walk(tree):
        if isinstance(node, (ast.If, ast.While)) and not isinstance(node.test, ast.Constant):
            kind = "while" if isinstance(node, ast.While) else "if"
            tests[node.lineno] = (kind, compile(ast.Expression(node.test), FILENAME, "eval"))
        if isinstance(node, (ast.For, ast.While)):
            loops[node.lineno] = (node.body[0].lineno, node.body[-1].end_lineno)
        if isinstance(node, ast.FunctionDef):
            defs.add(node.lineno)

    out, events, labels = [], [], {}
    env = dict(_SAFE)
    env["print"] = lambda *a, sep=" ", end="": out.append(sep.join(str(x) for x in a))
    env = {"__builtins__": env}
    in_call = [False]

    def stack(frame):
        frames = []
        while frame is not None:
            if frame.f_code.co_filename == FILENAME and not frame.f_code.co_name.startswith("<"):
                frames.append(frame)
            elif frame.f_code.co_filename == FILENAME and frame.f_code.co_name == "<module>" and not call:
                frames.append(frame)
            frame = frame.f_back
        result = []
        for f in reversed(frames):
            names = f.f_locals if f.f_code.co_name != "<module>" else {
                k: v for k, v in f.f_locals.items() if not k.startswith("__")}
            result.append([labels.get(id(f), ""), {k: _plain(copy.deepcopy(v)) for k, v in names.items() if _shown(v)}])
        return result

    def tracer(frame, event, arg):
        co = frame.f_code
        if co.co_filename != FILENAME or (co.co_name.startswith("<") and co.co_name != "<module>"):
            return None
        if co.co_name == "<module>" and call:
            return None                      # defining the functions isn't part of the trace
        if len(events) > MAX_STEPS:
            raise RuntimeError("too many steps")
        if event == "call":
            if co.co_name != "<module>":
                args = ", ".join(repr(frame.f_locals[n]) for n in co.co_varnames[:co.co_argcount])
                labels[id(frame)] = f"{co.co_name}({args})"
                events.append(("call", id(frame), frame.f_lineno, stack(frame), len(out), None))
            return tracer
        if event == "line":
            if frame.f_lineno in defs and co.co_name == "<module>":
                return tracer
            cond = None
            if frame.f_lineno in tests:
                cond = bool(eval(tests[frame.f_lineno][1], frame.f_globals, frame.f_locals))
            events.append(("line", id(frame), frame.f_lineno, stack(frame), len(out), cond))
        elif event == "return":
            events.append(("return", id(frame), frame.f_lineno, stack(frame), len(out),
                           None if co.co_name == "<module>" else _plain(arg)))
        return tracer

    old = sys.gettrace()
    try:
        if call:
            exec(code, env)
            runner = compile(call, "<call>", "eval")
            sys.settrace(tracer)
            eval(runner, env)
        else:
            sys.settrace(tracer)
            exec(code, env)
    except Exception as e:  # noqa: BLE001  (authoring error: report it with the page)
        sys.settrace(old)
        fail(f"running the code raised {type(e).__name__}: {e}")
    finally:
        sys.settrace(old)

    steps = []
    for i, (kind, fid, line, frames, _, cond) in enumerate(events):
        nxt = events[i + 1] if i + 1 < len(events) else None
        if kind == "call":
            steps.append({"k": "call", "l": line, "fr": frames, "o": events[i][4]})
            continue
        if kind == "return":
            module = frames and frames[-1][0] == "" and len(frames) == 1 and not call
            prev = events[i - 1] if i else None
            after = frames[:-1]
            if prev and prev[0] == "line" and prev[1] == fid:
                steps[-1]["o"] = events[i][4]
                if module:
                    steps[-1]["fr"] = frames
                else:
                    steps[-1].update(fr=after, ret=cond, who=frames[-1][0])
            elif not module:
                steps.append({"k": "ret", "l": line, "fr": after, "o": events[i][4],
                              "ret": cond, "who": frames[-1][0]})
            continue
        step = {"k": "line", "l": line}
        if cond is not None:
            step["c"] = cond
            step["t"] = tests[line][0]
        if nxt is not None:
            step["fr"] = nxt[3][:-1] if nxt[0] == "call" else nxt[3]
            step["o"] = nxt[4]
        else:
            step["fr"], step["o"] = frames, len(out)
        if line in loops and "c" not in step:
            later = next((e for e in events[i + 1:] if e[0] == "line" and e[1] == fid), None)
            lo, hi = loops[line]
            if later is None or not lo <= later[2] <= hi:
                step["end"] = True
        steps.append(step)
    if not steps:
        fail("the code ran no lines")
    return steps, out


def _swap(text, pairs):
    """Replace whole numbers, all at once (so 7 -> 9; 9 -> 7 swaps them)."""
    table = dict(pairs)
    return re.sub(r"(?<![\w.])\d+(?![\w.])", lambda m: table.get(m[0], m[0]), text)


def _build(match, where):
    def fail(why):
        raise PluginError(f"{where}: trace: {why}")

    spec, opts, python, variants = match["spec"], {}, None, []
    lines = spec.split("\n")
    for n, line in enumerate(lines):
        if line.strip() == "python:":
            python = "\n".join(lines[n + 1:]).rstrip("\n")
            break
        if not line.strip():
            continue
        key, _, value = line.strip().partition(":")
        key, value = key.strip(), value.strip()
        if key == "variant" and value.startswith("call ="):
            variants.append(value.partition("=")[2].strip())
        elif key == "variant":
            pairs = [tuple(s.strip() for s in p.split("->")) for p in value.split(";") if p.strip()]
            if any(len(p) != 2 for p in pairs):
                fail(f"can't read variant {value!r}")
            variants.append(pairs)
        elif key in ("title", "mode", "call", "watch", "array", "pointers", "range"):
            opts[key] = value
        else:
            fail(f"unknown line {line.strip()!r}")
    fence = FENCE.search(match["body"])
    if not fence:
        fail("no code block before <!-- /trace -->")
    indent = match["indent"]
    shown = "\n".join(l[len(indent):] if l.startswith(indent) else l
                      for l in fence["code"].rstrip("\n").split("\n"))
    if python is None:
        python = shown
    else:
        python = "\n".join(l[len(indent):] if l.startswith(indent) else l for l in python.split("\n"))
    if len(python.split("\n")) != len(shown.split("\n")):
        fail(f"{len(shown.splitlines())} lines shown but {len(python.splitlines())} lines of Python "
             f"({opts.get('title', '')!r})")
    mode = opts.get("mode", "walk")
    if mode not in ("walk", "practice"):
        fail(f"mode is walk or practice, not {mode!r}")

    versions = []
    for pairs in [[]] + variants:
        if isinstance(pairs, str):           # a different call, same code
            pairs, call = [], pairs
        else:
            call = _swap(opts.get("call", ""), pairs)
        code = _swap(shown, pairs)
        steps, out = _run(_swap(python, pairs), call, where)
        versions.append({"code": code.split("\n"), "call": call, "steps": steps, "out": out})
    data = {"mode": mode, "title": opts.get("title", ""), "versions": versions}
    for key in ("watch", "pointers", "range"):
        if opts.get(key):
            data[key] = opts[key].split()
    if opts.get("array"):
        data["array"] = opts["array"]
    blob = html.escape(json.dumps(data, separators=(",", ":")), quote=True)
    pre = html.escape(shown)
    block = (f'<div class="trace" data-trace="{blob}">'
             f'<pre class="trace-fallback"><code>{pre}</code></pre></div>')
    return "\n".join(indent + l for l in block.split("\n"))


def on_page_markdown(markdown, page, **kwargs):
    if "<!-- trace" not in markdown:
        return markdown
    where = page.file.src_uri
    return BLOCK.sub(lambda m: _build(m, where), markdown)
