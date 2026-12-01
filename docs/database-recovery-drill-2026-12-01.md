# Database recovery drill — 1 December 2026

## Scope

This drill used a fresh, read-only logical export from Supabase project `qbsiddpzkcielqvruqgj`. The export was restored into an isolated local Supabase stack running PostgreSQL 17.12. The production database was not reset, seeded or modified.

The working artifacts are held under Git-ignored `.tmp/recovery-drill-20261201/`. They contain authentication and controlled pre-launch application data. They must never be committed, printed, emailed unencrypted or uploaded to an unapproved location.

## Export evidence

Supabase CLI `3.4.0` produced separate role, schema and data artifacts.

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| `roles.sql` | 297 | `25873CEC56A2CC6514E204F420231777F85C03DA818CAA7090CDCDFA89776ECD` |
| `schema.sql` | 473,639 | `5012934BF54E60245E7F2F90E9A71938C70AAD5A2ACB4594A96DBD668626917E` |
| `data.sql` | 885,007 | `A7CE4F3CEA5CFA7EDA768473C3B9E4C9150ADA89F878A2EF3F1000C6BDBD2A6B` |

## Recovery procedure proved

1. Start a clean, isolated full Supabase stack using the same PostgreSQL major version.
2. Apply all repository migrations before loading the data export. All 57 migrations applied in filename order.
3. Clear only restorable application and Auth rows in the isolated target. Keep managed platform objects, migration metadata and Auth-owned sequences intact.
4. Load the data export with strict SQL error handling.
5. Compare source and restored aggregate invariants.
6. Run every rollback-safe database and security validator on the recovered data.
7. Reset only the isolated stack and repeat the complete suite against a clean database.

The first isolated load identified an important runbook detail: managed Auth sequences cannot be restarted by the dump role. Truncating the restorable Auth tables without `RESTART IDENTITY` preserved platform ownership and the second load completed with zero SQL errors.

## Results

- Fresh role, schema and data export: passed.
- Clean migration replay: 57/57 migrations passed.
- Recovered data load: passed with zero SQL errors.
- Recovered-data database/security suite: 19/19 passed.
- Clean-database database/security suite: 19/19 passed.
- Public tables protected by RLS: 72/72.
- Test rollback verification: all aggregate counts unchanged after the recovered-data suite.

| Invariant | Remote snapshot | Restored before tests | Restored after tests |
| --- | ---: | ---: | ---: |
| Repository migrations | 57 | 57 | 57 |
| Public tables | 72 | 72 | 72 |
| RLS-enabled public tables | 72 | 72 | 72 |
| Public policies | 99 | 99 | 99 |
| Public functions | 70 | 70 | 70 |
| Auth users | 7 | 7 | 7 |
| Profiles | 7 | 7 | 7 |
| Delivery orders | 7 | 7 | 7 |
| Payment intents | 11 | 11 | 11 |
| Payment transactions | 7 | 7 | 7 |
| Audit logs | 87 | 87 | 87 |
| Staff audit events | 35 | 35 | 35 |
| Fleet vehicles | 2 | 2 | 2 |
| Service zones | 7 | 7 | 7 |

Four validators were made independent of restored operational data. They now create transaction-local fleet fixtures, isolate capacity assertions from other real motorcycles, validate safe editable distance relationships instead of obsolete default values, and do not assume verified company plates remain placeholders. These are test-only changes and every fixture is rolled back.

## Private off-device custody

On 1 December 2026, after the founder explicitly authorized a private upload, the verified export was packaged with its manifest and placed in the founder's private OneDrive under `Dovid Logistics/Private Backups/Supabase/2026-12-01/`. The archive was not shared.

| Evidence | Result |
| --- | --- |
| Archive | `dovid-supabase-qbsiddpzkcielqvruqgj-20261201T0006Z.zip` |
| Bytes | 161,506 |
| Archive SHA-256 | `D3A39ACC02842C11FC1449C2CBC785DECCEC30519798115E076A4A3617411850` |
| Expected entries | 4/4 present |
| Dump integrity | All three extracted-entry SHA-256 values matched the verified source export |
| OneDrive state | OneDrive-managed file, client running, no pending/error state exposed, available on the device |
| Sharing state | `Not shared` |

Microsoft documents that OneDrive data is encrypted in transit and at rest, and that files remain private until shared. The custody check relied on the private synchronized folder and Windows OneDrive status; no database contents, credentials or signatures were printed. See [Data encryption in OneDrive and SharePoint](https://learn.microsoft.com/purview/data-encryption-in-odb-and-spo) and [Share OneDrive files and folders](https://support.microsoft.com/en-us/onedrive/share-files-and-folders-in-microsoft-onedrive).

The application is technically recoverable and the verified export now has private off-device custody. The founder must still approve and record the retention period, recovery-point objective, recovery-time objective and named recovery custodian; these business values were not inferred from the upload authorization. The Git-ignored local working copy remains sensitive and is not the custody record.
