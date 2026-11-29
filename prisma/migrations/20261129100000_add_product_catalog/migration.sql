CREATE TYPE "ProductUnit" AS ENUM ('UNIT', 'METER', 'SQUARE_METER', 'KILOGRAM', 'LITER', 'PACKAGE');

CREATE TABLE "CatalogProduct" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(2000),
    "sku" VARCHAR(60),
    "unit" "ProductUnit" NOT NULL DEFAULT 'UNIT',
    "costAmountInCents" INTEGER NOT NULL,
    "amountInCents" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'brl',
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CatalogProduct_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CatalogProduct_amounts_check" CHECK ("costAmountInCents" >= 0 AND "amountInCents" >= 0)
);

CREATE UNIQUE INDEX "CatalogProduct_organizationId_sku_key" ON "CatalogProduct"("organizationId", "sku");

CREATE INDEX "CatalogProduct_organizationId_archivedAt_createdAt_id_idx" ON "CatalogProduct"("organizationId", "archivedAt", "createdAt" DESC, "id" DESC);

ALTER TABLE "CatalogProduct" ADD CONSTRAINT "CatalogProduct_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
