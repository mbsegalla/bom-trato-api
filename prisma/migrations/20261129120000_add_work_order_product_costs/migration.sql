ALTER TABLE "WorkOrderItem"
ADD COLUMN "catalogProductId" UUID,
ADD COLUMN "unitCostInCents" INTEGER;

ALTER TABLE "WorkOrderItem" ADD CONSTRAINT "WorkOrderItem_product_cost_check" CHECK (
    ("catalogProductId" IS NULL AND "unitCostInCents" IS NULL)
    OR ("catalogProductId" IS NOT NULL AND "unitCostInCents" IS NOT NULL AND "unitCostInCents" >= 0)
);

UPDATE "WorkOrderItem" AS item
SET "catalogProductId" = source."catalogProductId",
    "unitCostInCents" = source."unitCostInCents"
FROM "QuoteItem" AS source, "WorkOrder" AS work_order
WHERE item."sourceQuoteItemId" = source."id"
  AND item."workOrderId" = work_order."id"
  AND work_order."quoteId" = source."quoteId"
  AND source."catalogProductId" IS NOT NULL;
