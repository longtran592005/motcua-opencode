-- Align chat_handoffs.answered_by with the optional Prisma relation.
-- NOT VALID avoids scanning or rejecting historical rows during deployment;
-- PostgreSQL enforces the constraint for new writes.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'chat_handoffs_answered_by_fk'
       AND conrelid = 'chat_handoffs'::regclass
  ) THEN
    ALTER TABLE "chat_handoffs"
      ADD CONSTRAINT "chat_handoffs_answered_by_fk"
      FOREIGN KEY ("answered_by") REFERENCES "users"("id")
      ON DELETE SET NULL ON UPDATE CASCADE
      NOT VALID;
  END IF;
END
$$;
