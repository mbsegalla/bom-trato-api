ALTER TYPE "ServiceUnit" ADD VALUE 'METER';
ALTER TYPE "ServiceUnit" ADD VALUE 'KILOGRAM';
ALTER TYPE "ServiceUnit" ADD VALUE 'LITER';
ALTER TYPE "ServiceUnit" ADD VALUE 'PACKAGE';

ALTER TABLE "QuoteItem" ADD COLUMN "catalogProductId" UUID,
ADD COLUMN "unitCostInCents" INTEGER;

CREATE INDEX "QuoteItem_catalogProductId_idx" ON "QuoteItem"("catalogProductId");

ALTER TABLE "QuoteItem" ADD CONSTRAINT "QuoteItem_catalogProductId_fkey" FOREIGN KEY ("catalogProductId") REFERENCES "CatalogProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "QuoteItem" ADD CONSTRAINT "QuoteItem_product_source_check" CHECK (
    ("catalogProductId" IS NULL AND "unitCostInCents" IS NULL)
    OR ("catalogProductId" IS NOT NULL AND "catalogServiceId" IS NULL AND "unitCostInCents" IS NOT NULL AND "unitCostInCents" >= 0)
);
