# Architecture
One process serves the compiled React client and /api/v1. The session resolves to one of two persistent identities. PostgreSQL owns conflict and uniqueness constraints. Authorize every record before serialization. Keep external calls outside transactions and expose no provider keys in SPA code. No public registration or paid fallback.
