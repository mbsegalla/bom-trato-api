ALTER TABLE "InventoryMovement" ADD COLUMN "reversalOfId" UUID;
CREATE UNIQUE INDEX "InventoryMovement_reversalOfId_key" ON "InventoryMovement"("reversalOfId");
