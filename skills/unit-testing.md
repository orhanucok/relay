When writing unit tests:

1. Use the project's existing test framework and file layout
2. Name each test for the scenario it checks ("returns null when input is empty")
3. Test one behavior per case; arrange-act-assert
4. Cover the happy path, edge cases, and error paths
5. Mock external I/O (network, filesystem, clock); keep tests deterministic
6. Assert on observable behavior, not internal implementation details
7. Make tests independent — no shared mutable state between cases
