# 3. Sorting

Sorting puts items in order, and each common sort gets there a different way at a different cost.

After this page you can:

- Trace the first passes of each common sort
- Give each sort's best, average, and worst case
- Recognize a sort from clues in its code

## Words to know

- **Pass:** one trip through the list, or through its unsorted part. Simple sorts are traced pass by pass.
- **Stable:** items with equal keys keep their original order. Sorting `5a 2 5b` (two 5s, told apart by letter) stably gives `2 5a 5b`, never `2 5b 5a`.
- **In place:** uses only O(1) extra memory. A sort can be stable without being in place, or the reverse.
- **Comparison sort:** orders items only by comparing two at a time, and can't beat O(n log n) on average. Radix, counting and bucket sort look at digits or value ranges instead.

The examples start from `29 4 17 8 42 11`. In the diagram below, compare sorted and reversed input.

<div class="viz" data-viz="sort" markdown>

*On the site, an interactive diagram here runs bubble, selection, insertion, and merge sort on sorted, random, and reversed input, and counts the comparisons.*

</div>

## Selection sort

1. Find the smallest item in the unsorted part.
2. Swap it with the first item of the unsorted part. That item is now sorted.
3. Repeat with the rest of the list.

> [!IMPORTANT]
> **Key idea:** Selection sort does the same amount of work whatever order the list starts in.

<!-- figure
row: start | 29 4 17 8 42 11
row: pass 1 | *4 *29 17 8 42 11 | swap 4 with 29
row: pass 2 | .4 *8 17 *29 42 11 | swap 8 with 29
-->
```text
start    29  4 17  8 42 11
pass 1    4 29 17  8 42 11     swap 4 with 29
pass 2    4  8 17 29 42 11     swap 8 with 29
```
<!-- /figure -->

**Best, average, worst:** O(n²) every time. It scans the whole unsorted part to be sure it found the smallest, even on sorted input.

The code, running on the first four items:

<!-- trace
title: Selection sort in code
call: selection_sort([29, 4, 17, 8])
array: items
pointers: i j smallest
watch: i j smallest
-->
```python
def selection_sort(items):
    for i in range(len(items) - 1):
        smallest = i                 # the clue: it remembers the smallest index
        for j in range(i + 1, len(items)):
            if items[j] < items[smallest]:
                smallest = j
        items[i], items[smallest] = items[smallest], items[i]   # one swap per pass
```

*On the site, this box runs selection sort one line at a time and shows every variable after each line.*
<!-- /trace -->

## Insertion sort

It works like sorting a hand of cards. The first item counts as sorted.

1. Take the next item.
2. Shift it left past every bigger item in the sorted part.
3. Repeat until every item has been placed.

> [!IMPORTANT]
> **Key idea:** Insertion sort is fast when items are close to their places, and slowest when they're in reverse order.

<!-- figure
row: start | 29 4 17 8 42 11
row: i = 1 | *4 29 17 8 42 11 | 4 moves past 29
row: i = 2 | 4 *17 29 8 42 11 | 17 stops at 4
-->
```text
start    29  4 17  8 42 11
i = 1     4 29 17  8 42 11     4 moves past 29
i = 2     4 17 29  8 42 11     17 stops at 4
```
<!-- /figure -->

- **Best:** O(n), on sorted input: each item is compared once. Nearly sorted is close.
- **Average and worst:** O(n²). Reversed input is worst: every item travels to the front.

The code, running on the first four items:

<!-- trace
title: Insertion sort in code
call: insertion_sort([29, 4, 17, 8])
array: items
pointers: i j
watch: i j value
-->
```python
def insertion_sort(items):
    for i in range(1, len(items)):
        value = items[i]
        j = i - 1
        while j >= 0 and items[j] > value:   # the clue: an inner while that walks left
            items[j + 1] = items[j]
            j -= 1
        items[j + 1] = value
```

*On the site, this box runs insertion sort one line at a time and shows every variable after each line.*
<!-- /trace -->

## Bubble sort

1. Compare each pair of neighbors, from left to right, and swap them if they're out of order. That's one pass, and it carries the largest remaining item to the end.
2. Repeat the pass on the items before it, until everything is in order.

<!-- figure
row: start | 29 4 17 8 42 11
row: pass 1 | 4 17 8 29 11 *42 | 42 bubbled up
-->
```text
start     29  4 17  8 42 11
pass 1     4 17  8 29 11 42     42 bubbled up
```
<!-- /figure -->

- **Best:** O(n), only for the version that stops after a pass with no swaps. Without that check, O(n²) always.
- **Average and worst:** O(n²).

The code, running on the first four items:

<!-- trace
title: Bubble sort in code
call: bubble_sort([29, 4, 17, 8])
array: items
pointers: j end
watch: end j
-->
```python
def bubble_sort(items):
    for end in range(len(items) - 1, 0, -1):
        for j in range(end):
            if items[j] > items[j + 1]:      # the clue: it compares neighbors
                items[j], items[j + 1] = items[j + 1], items[j]
```

*On the site, this box runs bubble sort one line at a time and shows every variable after each line.*
<!-- /trace -->

<details>
<summary>The early-stop version</summary>

```python
def bubble_sort(items):
    for end in range(len(items) - 1, 0, -1):
        swapped = False
        for j in range(end):
            if items[j] > items[j + 1]:
                items[j], items[j + 1] = items[j + 1], items[j]
                swapped = True
        if not swapped:                      # a pass with no swaps: already sorted
            return
```

</details>

## Shell sort

1. Insertion sort the items that are a **gap** apart.
2. Repeat with smaller and smaller gaps.
3. Finish with gap 1. That's plain insertion sort, and it's fast now because the list is nearly sorted.

This guide uses gaps that are powers of 2 minus 1, below the length (for 100 items: 63, 31, 15, 7, 3, 1).

**Best** O(n log n) on sorted input; **average** about O(n^1.5), depending on the gaps; **worst** O(n²) with poor gaps.

<details>
<summary>Shell sort in code</summary>

```python
def shell_sort(items, gaps):                 # gaps like [3, 1], largest first
    for gap in gaps:                         # the clue: a shrinking gap
        for i in range(gap, len(items)):
            value = items[i]
            j = i - gap
            while j >= 0 and items[j] > value:
                items[j + gap] = items[j]    # insertion sort, but gap apart
                j -= gap
            items[j + gap] = value
```

</details>

## Quicksort

> [!IMPORTANT]
> **Key idea:** The pivots set quicksort's speed: it's fast when they split the list near the middle, and slow when the splits are lopsided.

1. Pick a **pivot**. Many books use the last item; the course textbook and these pages use the **middle** item, at (low + high) // 2.
2. **Partition**: move smaller values to the left and larger values to the right.
3. Quicksort each side.

To partition:

1. `low` moves right while its item is smaller than the pivot.
2. `high` moves left while its item is bigger than the pivot.
3. If `low >= high`, stop: `high` ends the left part. Otherwise swap the two items, step both indexes once, and repeat.

<!-- figure
index: yes
row: start | 24 7 61 *15 38 3 50 | pivot 15
row: swap | *3 7 61 15 38 *24 50 | low stopped at 24, high at 3
row: swap | 3 7 *15 *61 38 24 50 | low stopped at 61, high at 15
row: done | 3 7 15 // 61 38 24 50 | low passed high
-->
```text
start    24  7 61 15 38  3 50     pivot 15
swap      3  7 61 15 38 24 50     low stopped at 24, high at 3
swap      3  7 15 61 38 24 50     low stopped at 61, high at 15
done      3  7 15 | 61 38 24 50   low passed high
```
<!-- /figure -->

The partition code, running on the same list:

<!-- trace
title: Quicksort's partition in code
call: partition([24, 7, 61, 15, 38, 3, 50], 0, 6)
array: items
pointers: low high
watch: pivot low high
-->
```python
def partition(items, low, high):
    pivot = items[(low + high) // 2]         # the clue: a pivot
    while True:
        while items[low] < pivot:
            low += 1
        while items[high] > pivot:
            high -= 1
        if low >= high:
            return high
        items[low], items[high] = items[high], items[low]
        low += 1
        high -= 1
```

*On the site, this box runs the partition one line at a time and shows every variable after each line.*
<!-- /trace -->

<details>
<summary>The rest of quicksort</summary>

```python
def quicksort(items, low, high):
    if low >= high:                          # 0 or 1 items: already sorted
        return
    split = partition(items, low, high)
    quicksort(items, low, split)             # the clue: it sorts each side
    quicksort(items, split + 1, high)
```

</details>

- **Best and average:** O(n log n). Good pivots split near the middle: about log n levels of O(n) work.
- **Worst:** O(n²), when every pivot is the smallest or largest value left, so each partition peels off one item. With a last-item pivot, sorted input does this.

## Merge sort

1. Split the list in half.
2. Merge sort each half.
3. **Merge** the sorted halves: keep taking the smaller of the two front items.

> [!IMPORTANT]
> **Key idea:** Merge sort's cost never depends on the input order, but merging needs O(n) extra memory.

<!-- figure
row: split | 29 4 17 // 8 42 11
row: sort halves | 4 17 29 // 8 11 42
row: merge | 4 8 11 17 29 42
-->
```text
split          29  4 17 | 8 42 11
sort halves     4 17 29 | 8 11 42
merge           4  8 11 17 29 42
```
<!-- /figure -->

The merge step in code, joining the two sorted halves:

<!-- trace
title: Merging two sorted halves
call: merge([4, 17, 29], [8, 11, 42])
array: merged
watch: i j
-->
```python
def merge(left, right):
    merged = []                              # the clue: a temporary list
    i = j = 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            merged.append(left[i])
            i += 1
        else:
            merged.append(right[j])
            j += 1
    merged += left[i:]
    merged += right[j:]
    return merged
```

*On the site, this box runs the merge one line at a time and shows every variable after each line.*
<!-- /trace -->

<details>
<summary>The rest of merge sort</summary>

```python
def merge_sort(items):
    if len(items) <= 1:                      # 0 or 1 items: already sorted
        return items
    mid = len(items) // 2                    # the clue: it halves the list
    left = merge_sort(items[:mid])
    right = merge_sort(items[mid:])
    return merge(left, right)                # then merges
```

</details>

**Best, average, worst:** O(n log n), always: halving gives log₂ n levels, and each level merges all n items. It needs O(n) extra memory for merging.

## Heap sort

1. Build a max-heap in place (see [heaps](08-trees-heaps.md)).
2. Swap the root, the largest item, with the heap's last item.
3. Shrink the heap by one. The largest item is now in its final place.
4. Percolate the new root down.
5. Repeat steps 2 to 4 until one item is left.

<!-- figure
index: yes
row: max-heap | *42 29 17 8 4 11 | largest at index 0
row: swap | *11 29 17 8 4 *42 | 42 is done
row: percolate | 29 11 17 8 4 .42 | 11 swaps with 29
-->
```text
index         0  1  2  3  4  5
max-heap     42 29 17  8  4 11     largest at index 0
swap         11 29 17  8  4 42     42 is done
percolate    29 11 17  8  4 42     11 swaps with 29
```
<!-- /figure -->

**Best, average, worst:** O(n log n): n rounds of an O(log n) percolate.

<details>
<summary>Heap sort in code</summary>

```python
def percolate_down(items, i, size):
    while 2 * i + 1 < size:                  # the clue: 2 * i + 1 is the left child
        child = 2 * i + 1
        if child + 1 < size and items[child + 1] > items[child]:
            child += 1                       # the larger child
        if items[i] >= items[child]:
            return
        items[i], items[child] = items[child], items[i]
        i = child

def heap_sort(items):
    for i in range(len(items) // 2 - 1, -1, -1):
        percolate_down(items, i, len(items))     # build the max-heap
    for end in range(len(items) - 1, 0, -1):
        items[0], items[end] = items[end], items[0]
        percolate_down(items, 0, end)
```

</details>

## Radix sort

For non-negative integers, one digit at a time, ones digit first:

1. Drop every number into one of 10 **buckets** by the current digit.
2. Read buckets 0 to 9 back in order.
3. Repeat with the next digit to the left.

<!-- figure
row: start | 170 45 802 2 66
row: ones | 170 802 2 45 66
row: tens | 802 2 45 66 170
row: hundreds | 2 45 66 170 802 | sorted
-->
```text
start      170  45 802   2  66
ones       170 802   2  45  66
tens       802   2  45  66 170
hundreds     2  45  66 170 802     sorted
```
<!-- /figure -->

**Best, average, worst:** O(nk), where the biggest value has k digits: k passes over n items.

<details>
<summary>Radix sort in code</summary>

```python
def radix_sort(items):
    place = 1
    while max(items) // place > 0:           # one pass per digit
        buckets = [[] for _ in range(10)]    # the clue: 10 buckets
        for x in items:
            buckets[x // place % 10].append(x)
        items = [x for bucket in buckets for x in bucket]
        place *= 10                          # the clue: ones, tens, hundreds
    return items
```

</details>

## Counting and bucket sort

- **Counting sort:** for integers in a small range of k values, count each value, then write each one out that many times. O(n + k) in every case.
- **Bucket sort:** spread values into buckets by range, sort each bucket, and join them. O(n + k) best and average, when values spread evenly; O(n²) worst, when everything lands in one bucket.

## Trace it yourself

Each box stops before every new value so you can work it out first. When a line changes the list, the answer box starts with the old list: edit the numbers that moved. **Try other numbers** runs the same code on a different list.

### One pass of bubble sort

<!-- trace
title: One pass of bubble sort
mode: practice
call: bubble_pass([31, 12, 45, 8])
variant: call = bubble_pass([9, 26, 5, 14])
array: items
pointers: j
watch: j
-->
```python
def bubble_pass(items):
    for j in range(len(items) - 1):
        if items[j] > items[j + 1]:
            items[j], items[j + 1] = items[j + 1], items[j]
    return items
```

*On the site, you step through this code and type each new value before it's shown.*
<!-- /trace -->

### Insertion sort

<!-- trace
title: Insertion sort on three items
mode: practice
call: insertion_sort([22, 6, 13])
variant: call = insertion_sort([15, 30, 4])
array: items
pointers: i j
watch: i j value
-->
```python
def insertion_sort(items):
    for i in range(1, len(items)):
        value = items[i]
        j = i - 1
        while j >= 0 and items[j] > value:
            items[j + 1] = items[j]
            j -= 1
        items[j + 1] = value
```

*On the site, you step through this code and type each new value before it's shown.*
<!-- /trace -->

## All sorts at a glance

| Sort | Best | Average | Worst | Stable | In place |
|---|---|---|---|---|---|
| Selection | O(n²) | O(n²) | O(n²) | No | Yes |
| Insertion | O(n) | O(n²) | O(n²) | Yes | Yes |
| Bubble (early stop) | O(n) | O(n²) | O(n²) | Yes | Yes |
| Shell | O(n log n) | ~O(n^1.5) | O(n²) | No | Yes |
| Quicksort | O(n log n) | O(n log n) | O(n²) | No | Yes |
| Merge | O(n log n) | O(n log n) | O(n log n) | Yes | No |
| Heap | O(n log n) | O(n log n) | O(n log n) | No | Yes |
| Radix | O(nk) | O(nk) | O(nk) | Yes | No |
| Counting | O(n + k) | O(n + k) | O(n + k) | Yes | No |
| Bucket | O(n + k) | O(n + k) | O(n²) | Yes* | No |

\* if each bucket's sort is stable.

## Spot the sort

| Clue in the code | Sort |
|---|---|
| inner loop tracks the smallest index; one swap per pass | Selection |
| inner `while` walking left (`j -= 1`) past bigger items | Insertion |
| swaps neighbors `items[j]`, `items[j + 1]`; big values bubble up | Bubble |
| a shrinking `gap` | Shell |
| `pivot`, `partition`, `split` | Quicksort |
| halves repeatedly, then merges into a temporary list | Merge |
| `heapify`, `percolate_down`, `2 * i + 1` | Heap |
| digit places, `% 10`, 10 buckets | Radix |
| a `count` list indexed by value | Counting |
| buckets filled by value range, each sorted | Bucket |

## Questions

- **3.1** Students sorted by name are then sorted by grade. Which property keeps students with the same grade in name order?

  A. In place

  B. Comparison-based

  C. Divide and conquer

  D. Stable

  <!-- answer:3.1 choice: D -->

  <details>
  <summary>Answer</summary>

  - **D.** Stable sorts never reorder equal keys, so name order survives within each grade. A is about memory, not order.

  </details>

- **3.2** Start from `15 6 40 2 23 9` each time.

  **a)** What is the list after selection sort's pass 1?

  A. `2 6 40 15 23 9`

  B. `2 15 6 40 23 9`

  C. `6 15 2 23 9 40`

  D. `15 6 9 2 23 40`

  <!-- answer:3.2a choice: A -->

  **b)** What is the list after bubble sort's pass 1?

  A. `6 15 2 23 40 9`

  B. `6 2 15 9 23 40`

  C. `6 15 2 23 9 40`

  D. `2 6 40 15 23 9`

  <!-- answer:3.2b choice: C -->

  **c)** What is the list after insertion sort has finished the passes for i = 1, 2 and 3?

  A. `6 15 40 2 23 9`

  B. `2 6 15 40 23 9`

  C. `6 2 15 40 23 9`

  D. `2 6 15 23 40 9`

  <!-- answer:3.2c choice: B -->

  <details>
  <summary>Answer</summary>

  - **a)** **A.** The smallest, 2, swaps with 15. B shifts everything right instead of swapping; D moves the largest to the end.
  - **b)** **C.** 15↔6, 40↔2, 40↔23, 40↔9: 40 ends last. A misses the last pair; B is after pass 2.
  - **c)** **B.** 6 moves before 15, 40 stays, 2 moves to the front. A stops after i = 2; C moves 2 only one place.

  </details>

- **3.3** Quicksort partitions `36 12 50 21 8 44 17`, using the middle item as the pivot.

  **a)** What is the pivot?

  A. 36

  B. 21

  C. 17

  D. 8

  <!-- answer:3.3a choice: B -->

  **b)** What is the list after partitioning?

  A. `8 12 17 21 36 44 50`

  B. `17 12 50 21 8 44 36`

  C. `17 12 8 21 50 44 36`

  D. `12 8 17 21 36 50 44`

  <!-- answer:3.3b choice: C -->

  <details>
  <summary>Answer</summary>

  - **a)** **B.** Index (0 + 6) // 2 = 3 holds 21. C is the last item, the pivot in many other books.
  - **b)** **C.** low stops at 36, high at 17: swap. low stops at 50, high at 8: swap. Both stop on 21 at index 3, so it's done. B stops after one swap; A sorts the whole list, which partitioning doesn't do.

  </details>

- **3.4** Merge sort on `40 5 22 17 8 31 2 60`.

  **a)** What are the two sorted halves just before the last merge?

  A. `40 5 22 17` and `8 31 2 60`

  B. `2 5 8 17` and `22 31 40 60`

  C. `2 8 22 40` and `5 17 31 60`

  D. `5 17 22 40` and `2 8 31 60`

  <!-- answer:3.4a choice: D -->

  **b)** How many levels of halving does merge sort need for 32 items?

  A. 4

  B. 5

  C. 6

  D. 16

  <!-- answer:3.4b choice: B -->

  <details>
  <summary>Answer</summary>

  - **a)** **D.** The halves are `40 5 22 17` and `8 31 2 60`, each sorted. A forgets to sort them; B splits by value, as quicksort would.
  - **b)** **B.** 32 → 16 → 8 → 4 → 2 → 1: log₂ 32 = 5. C counts the 32 as a level too.

  </details>

- **3.5** Radix sort on `305 18 62 941 7 120`.

  **a)** What is the list after the ones-digit pass?

  A. `120 941 62 305 7 18`

  B. `120 18 305 62 7 941`

  C. `18 7 305 62 941 120`

  D. `7 18 62 120 305 941`

  <!-- answer:3.5a choice: A -->

  **b)** How many passes does it take in all?

  A. 1

  B. 2

  C. 3

  D. 6

  <!-- answer:3.5b choice: C -->

  <details>
  <summary>Answer</summary>

  - **a)** **A.** Buckets 0: 120, 1: 941, 2: 62, 5: 305, 7: 7, 8: 18. B sorts by the leading digit; C reads the buckets 9 to 0.
  - **b)** **C.** The largest, 941, has 3 digits: 3 passes. D is one pass per item.

  </details>

- **3.6** What is the Big-O of each sort on n items?

  **a)** Bubble sort that stops early, on a list that's already sorted

  A. O(log n)

  B. O(n)

  C. O(n log n)

  D. O(n²)

  <!-- answer:3.6a choice: B -->

  **b)** Selection sort, on a list that's already sorted

  A. O(log n)

  B. O(n)

  C. O(n log n)

  D. O(n²)

  <!-- answer:3.6b choice: D -->

  **c)** Quicksort, when every pivot is the largest value left

  A. O(log n)

  B. O(n)

  C. O(n log n)

  D. O(n²)

  <!-- answer:3.6c choice: D -->

  <details>
  <summary>Answer</summary>

  - **a)** **B.** One swap-free pass ends bubble sort.
  - **b)** **D.** Selection sort always scans the unsorted part. B is insertion sort's best case, not selection's.
  - **c)** **D.** A max-value pivot peels off one item per partition: n levels of O(n). C is quicksort's average.

  </details>

- **3.7** Recognize each sort from its code.

  **a)** Which sort is `mystery`?

  ```python
  def mystery(items):
      for i in range(1, len(items)):
          j = i
          while j > 0 and items[j - 1] > items[j]:
              items[j - 1], items[j] = items[j], items[j - 1]
              j -= 1
  ```

  A. Insertion

  B. Bubble

  C. Selection

  D. Shell

  <!-- answer:3.7a choice: A -->

  **b)** Which sort is `mystery2`?

  ```python
  def mystery2(items):
      groups = [[] for _ in range(10)]
      for x in items:
          groups[x * 10 // (max(items) + 1)].append(x)
      for g in groups:
          g.sort()
      return [x for g in groups for x in g]
  ```

  A. Radix

  B. Counting

  C. Bucket

  D. Merge

  <!-- answer:3.7b choice: C -->

  <details>
  <summary>Answer</summary>

  - **a)** **A.** It swaps neighbors, but each inner `while` starts at `i` and walks left until the item fits. Bubble sort, B, sweeps the whole list left to right each pass.
  - **b)** **C.** Values are grouped by range, not by a digit, and each group is sorted. Radix, A, would use `% 10` on one digit per pass.

  </details>

- **3.8** Pick the best sort for each job.

  **a)** The list is almost sorted already.

  A. Insertion sort

  B. Heap sort

  C. Merge sort

  D. Quicksort

  <!-- answer:3.8a choice: A -->

  **b)** The sort must be O(n log n) even in the worst case and use only O(1) extra memory.

  A. Insertion sort

  B. Heap sort

  C. Merge sort

  D. Quicksort

  <!-- answer:3.8b choice: B -->

  **c)** The sort must be O(n log n) even in the worst case and keep equal items in their original order.

  A. Insertion sort

  B. Heap sort

  C. Merge sort

  D. Quicksort

  <!-- answer:3.8c choice: C -->

  <details>
  <summary>Answer</summary>

  - **a)** **A.** Few items are out of place, so insertion sort nears O(n). The other three still do O(n log n) work.
  - **b)** **B.** Heap sort is always O(n log n) and sorts in place. C needs O(n) extra memory, and D's worst case is O(n²).
  - **c)** **C.** Merge sort is always O(n log n) and stable. B has the speed but isn't stable.

  </details>

- **3.9** Type the list. Start from `34 9 27 5 18` each time, and separate the numbers with spaces.

  **a)** What is the list after pass 1 of each sort? For insertion sort, give the list after the passes for i = 1 and i = 2.

  <!-- answer:3.9a blanks: Selection sort, after pass 1 => 5 9 27 34 18 | 5,9,27,34,18; Bubble sort, after pass 1 => 9 27 5 18 34 | 9,27,5,18,34; Insertion sort, after i = 2 => 9 27 34 5 18 | 9,27,34,5,18 -->

  <details>
  <summary>Answer</summary>

  - **Selection:** `5 9 27 34 18`. The smallest item, 5, swaps with the first item, 34.
  - **Bubble:** `9 27 5 18 34`. 34 is bigger than every neighbor it meets, so it swaps its way to the end.
  - **Insertion:** `9 27 34 5 18`. For i = 1, 9 moves in front of 34. For i = 2, 27 moves in front of 34 and stops at 9.

  </details>
