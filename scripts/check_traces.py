#!/usr/bin/env python3
"""CI check: hooks/traces.py records the same steps on this Python as when the pages were written.

The trace hook runs each example with sys.settrace, and which lines fire an
event has shifted between Python versions. This runs three small programs (a
while loop, a for loop with break and continue, and a recursive function) and
compares the lines, conditions, and returns with the expected run.

    python3 scripts/check_traces.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "hooks"))
import traces  # noqa: E402

CASES = [
    ("while loop",
     "total = 0\nk = 1\nwhile k <= 7:\n    total = total + k\n    k = k + 3\nprint(total)", "",
     [1, 2, 3, 4, 5, 3, 4, 5, 3, 4, 5, 3, 6], ["12"], {"total": 12, "k": 10}),
    ("for with break and continue",
     "for n in range(1, 9):\n    if n % 5 == 0:\n        break\n    if n % 2 == 0:\n        continue\n    print(n)", "",
     [1, 2, 4, 6, 1, 2, 4, 5, 1, 2, 4, 6, 1, 2, 4, 5, 1, 2, 3], ["1", "3"], {"n": 5}),
    ("for loop that runs out",
     "s = 0\nfor i in range(2):\n    s = s + i\nprint(s)", "",
     [1, 2, 3, 2, 3, 2, 4], ["1"], {"s": 1, "i": 1}),
    ("recursion",
     "def Factorial(n):\n    if n <= 1:\n        return 1\n    return n * Factorial(n - 1)", "Factorial(3)",
     [1, 2, 4, 1, 2, 4, 1, 2, 3, 4, 4], [], None),
]


def main():
    bad = 0
    for name, source, call, lines, out, final in CASES:
        steps, got_out = traces._run(source, call, name)
        got = [s["l"] for s in steps]
        problems = []
        if got != lines:
            problems.append(f"lines {got}, expected {lines}")
        if got_out != out:
            problems.append(f"output {got_out}, expected {out}")
        if final is not None and steps[-1]["fr"][0][1] != final:
            problems.append(f"final values {steps[-1]['fr'][0][1]}, expected {final}")
        if name == "for loop that runs out" and not steps[5].get("end"):
            problems.append("the loop's last check isn't marked as its end")
        if name == "recursion":
            rets = [s.get("ret") for s in steps if "ret" in s]
            if rets != [1, 2, 6] or max(len(s["fr"]) for s in steps) != 3:
                problems.append(f"returns {rets}, expected [1, 2, 6] with a stack 3 deep")
        print(("FAIL  " if problems else "ok    ") + name + "".join("\n      " + p for p in problems))
        bad += bool(problems)
    if bad:
        sys.exit(f"{bad} trace case(s) differ on Python {sys.version.split()[0]}")


if __name__ == "__main__":
    main()
