When writing SQL queries:

1. Select only the columns you need; avoid SELECT *
2. Always use parameterized queries — never concatenate user input
3. Make JOIN conditions explicit and check for unintended fan-out
4. Add WHERE filters that can use an index
5. Be explicit about NULL handling in comparisons and aggregates
6. Use transactions for multi-statement writes
7. Test against a realistic row count, not just one row
