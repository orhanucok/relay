When writing regular expressions:

1. State in plain words what the pattern should match before writing it
2. Anchor the pattern (^ $) when matching whole strings
3. Escape literal special characters
4. Prefer explicit character classes over overly broad wildcards
5. Use non-greedy quantifiers when matching the shortest span
6. Add at least three test strings: a match, a near-miss, and an edge case
7. Comment complex patterns or use verbose/extended mode where supported
