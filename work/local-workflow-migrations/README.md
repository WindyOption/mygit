# Local workflow migration

0000 is a generated baseline of the already-restored work tables; do not apply it to the existing local database. 0001 is the additive review-workflow delta. Legacy production drizzle migrations are unchanged. This local migration chain must not be published to production without reconciling the imported baseline and migration history.

Existing scheduled_at values are retained as task start times. Existing completed records are preserved; new completion must use the review and supervisor actions. The test-identity selector is development-only, not a login system; bind this test service to loopback only.
