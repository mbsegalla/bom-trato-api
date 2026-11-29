CREATE TABLE "ProductInventory" (
    "productId" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "balanceInThousandths" INTEGER NOT NULL DEFAULT 0,
    "minimumInThousandths" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ProductInventory_pkey" PRIMARY KEY ("productId"),
    CONSTRAINT "ProductInventory_balance_check" CHECK ("balanceInThousandths" >= 0 AND "minimumInThousandths" >= 0),
    CONSTRAINT "ProductInventory_productId_fkey" FOREIGN KEY ("productId") REFERENCES "CatalogProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "InventoryMovement" (
    "id" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "deltaInThousandths" INTEGER NOT NULL,
    "balanceInThousandths" INTEGER NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InventoryMovement_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "InventoryMovement_quantity_check" CHECK ("deltaInThousandths" <> 0 AND "balanceInThousandths" >= 0),
    CONSTRAINT "InventoryMovement_productId_fkey" FOREIGN KEY ("productId") REFERENCES "ProductInventory"("productId") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "InventoryMovement_productId_requestId_key" ON "InventoryMovement"("productId", "requestId");
CREATE INDEX "InventoryMovement_productId_createdAt_id_idx" ON "InventoryMovement"("productId", "createdAt" DESC, "id" DESC);
