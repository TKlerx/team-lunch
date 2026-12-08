ALTER TABLE "auth_access_users"
  ADD COLUMN "entra_tenant_id" UUID,
  ADD COLUMN "entra_object_id" UUID,
  ADD CONSTRAINT "auth_access_users_entra_pair_check"
    CHECK (("entra_tenant_id" IS NULL) = ("entra_object_id" IS NULL));

CREATE UNIQUE INDEX "auth_access_users_entra_tenant_id_entra_object_id_key"
  ON "auth_access_users"("entra_tenant_id", "entra_object_id");
