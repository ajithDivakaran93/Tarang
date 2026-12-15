# Company Master bulk import

Admin → Company Master → Bulk import companies accepts UTF-8 CSV with the exact header `name,shortName,website`. Excel users must Save As CSV UTF-8. Limit: 5,000 rows / 2 MB per file, 50 rows per callable. Preview is read-only. Review aliases and eligibility, then confirm import. Existing normalized names are skipped, ambiguous legacy records fail closed, and new records use the existing transactional name reservation mechanism. New records are ACTIVE; no existing records are overwritten or reactivated. Each row commits independently, so interrupted imports may be partial; preview again before retrying. No alias matching or direct XLSX parsing is implemented. Research metadata belongs in a separate source sheet, not the current Company Master schema.

Deploy the two callables `previewBulkCompanies` and `importBulkCompanies` and the matching Hosting build. Review and test using dedicated non-production data before importing a directory. No production data has been seeded by this change.

## Hosted acceptance — 2026-12-15

The product owner reports completing the bulk company import on the hosted `tarang-website` environment. The initial Kerala directory candidate CSV contained 350 normalized unique names; the exact created, skipped and failed counts have not been supplied and must not be inferred from the file size. Wider directory coverage, alias/eligibility review and automated authorization, concurrency and failure-path regression checks remain open. No business rules or use-case acceptance criteria are changed by this status update.
