# Delivery Packaging

Keep runtime/private/generated files out of the Git repository.

- Share the real delivery database dump separately as a sanitized file. Do not commit ad hoc local dumps or backups.
- Share model weights separately or through approved storage. Do not commit local weight files such as `best.pt`, `last.pt`, or `weights/`.
- Runtime uploads under `OdontoX/backend/uploads/` are local/generated data and should not be committed.
- Commit only source code, documented schema files, and explicit migrations.
