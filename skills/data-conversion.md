When converting between data formats (JSON, YAML, CSV, etc.):

1. Confirm the exact source and target schema before starting
2. Preserve all data; never silently drop fields
3. Handle nulls, empty values, and missing keys explicitly
4. Quote and escape correctly for the target format
5. Keep types intact (numbers stay numbers, booleans stay booleans)
6. Validate the output parses back cleanly
7. For large inputs, stream rather than loading everything into memory
